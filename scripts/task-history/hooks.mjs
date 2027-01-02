import { randomUUID } from "node:crypto";

import { key, addRecord } from "./store.mjs";

const agentEvents = new Set(["SubagentStart", "SubagentStop"]);
const requestEvents = new Set(["PreModelRequest", "PostModelRequest"]);
const activityEvents = new Set(["SessionStart", "SessionEnd", "Interrupt", "Stop", "UserPromptSubmit"]);
const usageKeys = [
  "input_tokens", "cached_input_tokens", "output_tokens", "reasoning_output_tokens", "total_tokens",
];
const detailKeys = {
  input_tokens_details: ["cached_tokens"],
  output_tokens_details: ["reasoning_tokens"],
};

export function identifier(value) {
  return typeof value === "string" && /^[\w.:/@+-]{1,160}$/.test(value) ? value : null;
}

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function tokenUsage(source) {
  const breakdown = {};
  for (const field of [...usageKeys, "cache_write_input_tokens"]) {
    const value = tokenCount(source?.[field]);
    if (value !== null) breakdown[field] = value;
  }
  for (const [group, fields] of Object.entries(detailKeys)) {
    const counts = {};
    for (const field of fields) {
      const value = tokenCount(source?.[group]?.[field]);
      if (value !== null) counts[field] = value;
    }
    if (Object.keys(counts).length) breakdown[group] = counts;
  }
  return {
    token_counts: {
      input_tokens: breakdown.input_tokens ?? null,
      cached_input_tokens: breakdown.cached_input_tokens ?? breakdown.input_tokens_details?.cached_tokens ?? null,
      output_tokens: breakdown.output_tokens ?? null,
      reasoning_output_tokens: breakdown.reasoning_output_tokens ?? breakdown.output_tokens_details?.reasoning_tokens ?? null,
      total_tokens: breakdown.total_tokens ?? null,
    },
    source_usage: source && typeof source === "object" ? breakdown : null,
  };
}

function bindingFor(db, session, turn) {
  return db.prepare("SELECT * FROM bindings WHERE session_id = ? AND turn_id = ?").get(session, turn ?? "");
}

function bindSubmittedTurn(db, prompt, session, turn) {
  if (!turn || typeof prompt !== "string") return;
  const marker = /^PMCC task history: ([\w.-]{1,80}) round ([1-9]\d*)(?: pass ([\w.:/@+-]{1,160}))?(?:\r?\n|$)/.exec(prompt);
  let binding;
  if (marker && Number.isSafeInteger(Number(marker[2]))) {
    const [, reference, round, pass] = marker;
    const task = db.prepare("SELECT id FROM tasks WHERE id = ? OR number = ?").get(reference, reference);
    if (!task) throw new Error("Unknown task history marker");
    binding = { task_id: task.id, round: Number(round), pass: pass ?? null };
  } else {
    binding = bindingFor(db, session, null);
  }
  if (!binding) return;
  const previous = bindingFor(db, session, turn);
  if (previous && previous.task_id !== binding.task_id) {
    if (marker) throw new Error("Conflicting task history markers");
    return;
  }
  db.prepare(`
    INSERT INTO bindings (session_id, turn_id, task_id, round, pass, role, model, provider, reasoning_effort)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (session_id, turn_id) DO NOTHING
  `).run(session, turn, binding.task_id, binding.round, binding.pass, binding.role ?? null,
    binding.model ?? null, binding.provider ?? null, binding.reasoning_effort ?? null);
}

function openAgentExecution(db, agent, session, turn, direct) {
  if (!agent) return null;
  const open = db.prepare(`
    SELECT start.task_id, start.data FROM records AS start
    WHERE start.type = 'agent_execution' AND json_extract(start.data, '$.agent_id') = ?
      AND json_extract(start.data, '$.boundary') = 'start'
      AND NOT EXISTS (
        SELECT 1 FROM records AS finish
        WHERE finish.type = 'agent_execution' AND json_extract(finish.data, '$.boundary') = 'end'
          AND json_extract(finish.data, '$.execution_id') = json_extract(start.data, '$.execution_id')
      )
  `).all(agent).map(({ task_id, data }) => ({ task_id, ...JSON.parse(data) }));
  const candidates = direct
    ? open.filter(visit => visit.task_id === direct.task_id && visit.round === direct.round && visit.pass === direct.pass)
    : open;
  const sameTurn = candidates.filter(visit => visit.session_id === session && visit.turn_id === turn);
  if (sameTurn.length === 1) return sameTurn[0];
  return candidates.length === 1 ? candidates[0] : null;
}

function alreadyStopped(db, agent, session, turn, sourceId, direct) {
  if (!agent && !sourceId) return false;
  const stops = db.prepare(`
    SELECT task_id, data FROM records WHERE type = 'agent_execution'
      AND json_extract(data, '$.boundary') = 'end'
      AND json_extract(data, '$.session_id') = ? AND json_extract(data, '$.turn_id') IS ?
      AND json_extract(data, '$.agent_id') IS ?
  `).all(session, turn, agent);
  return stops.some(({ task_id, data }) => {
    const visit = JSON.parse(data);
    if (sourceId && visit.source_event_id === sourceId) return true;
    return agent && (!direct || (task_id === direct.task_id && visit.round === direct.round && visit.pass === direct.pass));
  });
}

// Only this allowlisted metadata reaches SQLite. Hook prompts, transcripts and errors never do.
export function recordHook(db, payload, time) {
  const event = payload?.hook_event_name;
  if (!agentEvents.has(event) && !requestEvents.has(event) && !activityEvents.has(event)) return;
  const session = identifier(payload.session_id);
  if (!session) return;
  const turn = identifier(payload.turn_id);
  const agent = identifier(payload.agent_id);
  if (event === "UserPromptSubmit") {
    if (typeof payload.prompt === "string" && /\bdry run only\b/i.test(payload.prompt)) return;
    bindSubmittedTurn(db, payload.prompt, session, turn);
  }
  const sessionBoundary = event === "SessionStart" || event === "SessionEnd";
  const direct = turn || sessionBoundary ? bindingFor(db, session, turn) : null;
  const sourceId = identifier(payload.event_id);
  // Resolve stop replays in the original scope before looking for another open visit.
  if (event === "SubagentStop" && alreadyStopped(db, agent, session, turn, sourceId, direct)) return;
  // A start belongs to the current bound round and pass even if the runtime reuses an agent ID.
  const execution = event === "SubagentStart" ? null : openAgentExecution(db, agent, session, turn, direct);
  const binding = direct ?? execution;
  if (!binding) return;
  const agentType = identifier(payload.agent_type);
  const isAgent = agent !== null || agentType !== null;
  const metadata = {
    source: "codex_hook",
    source_event: event,
    round: binding.round,
    pass: binding.pass,
    session_id: session,
    thread_id: identifier(payload.thread_id),
    turn_id: turn,
    agent_id: agent,
    execution_id: execution?.execution_id ?? null,
    role: agentType ?? (isAgent ? execution?.role ?? null : binding.role),
    model: identifier(payload.model) ?? (isAgent ? execution?.model ?? null : binding.model),
    provider: identifier(payload.model_provider ?? payload.provider) ?? (isAgent ? execution?.provider ?? null : binding.provider),
    reasoning_effort: identifier(payload.reasoning_effort) ?? (isAgent ? execution?.reasoning_effort ?? null : binding.reasoning_effort),
  };
  if (agentEvents.has(event)) {
    const executionId = execution?.execution_id ??
      (agent ? key(binding.task_id, session, turn, agent, binding.round, binding.pass) : null);
    const recordId = executionId ? key(executionId, event) : key(session, sourceId ?? randomUUID(), event);
    addRecord(db, binding.task_id, "agent_execution", recordId, time, {
      ...metadata,
      source_event_id: sourceId,
      execution_id: executionId,
      boundary: event === "SubagentStart" ? "start" : "end",
      outcome: event === "SubagentStop" ? "stopped" : null,
    }, true);
    return;
  }

  if (requestEvents.has(event)) {
    const attempt = identifier(payload.attempt_id);
    const request = identifier(payload.request_id);
    const attemptNumber = tokenCount(payload.attempt_number);
    const attemptKey = attempt ?? (request && attemptNumber !== null ? [request, attemptNumber] : null);
    const attemptId = attemptKey ? key(binding.task_id, session, turn, agent, attemptKey) : null;
    const boundary = event === "PreModelRequest" ? "start" : "end";
    const response = identifier(payload.response_id);
    const deliveryKey = attemptId ?? (boundary === "end" && response ? ["response", response] : sourceId);
    const recordId = deliveryKey ? key(binding.task_id, session, turn, agent, deliveryKey, event) : null;
    const status = ["completed", "cancelled", "failed"].includes(payload.status) ? payload.status : null;
    addRecord(db, binding.task_id, "request_boundary", recordId ?? key(session, turn, time, event, randomUUID()), time, {
      ...metadata,
      boundary,
      attempt_id: attemptId,
      source_attempt_id: attempt,
      source_request_id: request,
      source_attempt_number: attemptNumber,
      source_event_id: sourceId,
      source_response_id: response,
      source_request_kind: identifier(payload.kind),
      outcome: boundary === "end" ? status : null,
      ...tokenUsage(boundary === "end" ? payload.token_usage : null),
    }, true);
    return;
  }

  const activityId = sourceId ?? (turn ? key(turn, agent) : randomUUID());
  addRecord(db, binding.task_id, "session_activity", key(session, activityId, event), time, metadata, true);
}
