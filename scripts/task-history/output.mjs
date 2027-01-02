import { recordsFor } from "./store.mjs";

function chronology(records) {
  const visits = new Map();
  for (const row of records.filter(row => row.type === "lifecycle" && row.boundary !== "mark")) {
    const id = JSON.stringify([row.phase, row.round, row.visit_id]);
    const visit = visits.get(id) ?? { phase: row.phase, round: row.round, visit_id: row.visit_id, start: null, end: null };
    visit[row.boundary] = row;
    visits.set(id, visit);
  }
  return [...visits.values()].map(({ start, end, ...visit }) => ({
    ...visit,
    started_at: start?.occurred_at ?? null,
    ended_at: end?.occurred_at ?? null,
    outcome: end?.outcome ?? null,
    elapsed_ms: start && end ? Date.parse(end.occurred_at) - Date.parse(start.occurred_at) : null,
  }));
}

function journal(records) {
  const rounds = new Map();
  for (const record of records.filter(row => row.type === "journal")) {
    if (!rounds.has(record.round)) rounds.set(record.round, { round: record.round, decisions: [], findings: Object.create(null) });
    const round = rounds.get(record.round);
    if (record.finding_id === null) round.decisions.push(record);
    else (round.findings[record.finding_id] ??= []).push(record);
  }
  return [...rounds.values()];
}

function usage(records) {
  const attempts = new Map();
  for (const row of records.filter(row => row.type === "request_boundary")) {
    const id = row.attempt_id ?? row.id;
    const attempt = attempts.get(id) ?? {};
    attempt[row.boundary] = row;
    attempts.set(id, attempt);
  }
  const groups = new Map();
  for (const { start, end } of attempts.values()) {
    const role = end?.role ?? start?.role ?? null;
    const model = end?.model ?? start?.model ?? null;
    const provider = end?.provider ?? start?.provider ?? null;
    const id = JSON.stringify([role, model, provider]);
    const group = groups.get(id) ?? {
      role, model, provider, end_observations: 0, paired_attempts: 0,
      unidentified_starts: 0, identifiable_starts_without_end: 0, ends_without_start: 0,
      ends_without_usage: 0, ends_with_partial_usage: 0, reported_token_sums: {},
      observations: [],
    };
    if (end) {
      group.end_observations++;
      if (start) group.paired_attempts++;
      else group.ends_without_start++;
      const knownCounts = Object.entries(end.token_counts).filter(([, count]) => count !== null);
      if (knownCounts.length === 0) group.ends_without_usage++;
      else if (knownCounts.length < Object.keys(end.token_counts).length) group.ends_with_partial_usage++;
      for (const [kind, count] of knownCounts) {
        group.reported_token_sums[kind] = (group.reported_token_sums[kind] ?? 0) + count;
      }
    } else if (start.attempt_id) group.identifiable_starts_without_end++;
    else group.unidentified_starts++;
    group.observations.push({ start: start ?? null, end: end ?? null });
    groups.set(id, group);
  }
  return {
    coverage: {
      hook_records: records.filter(row => row.source === "codex_hook").length,
      request_boundary_records: records.filter(row => row.type === "request_boundary").length,
      unidentified_roles: [...attempts.values()].filter(({ start, end }) => !(end?.role ?? start?.role)).length,
      unidentified_models: [...attempts.values()].filter(({ start, end }) => !(end?.model ?? start?.model)).length,
    },
    groups: [...groups.values()],
  };
}

export function historyOutput(db, task, command) {
  const records = recordsFor(db, task.id);
  if (command === "export") return [{ schema_version: 1, type: "task", ...task }, ...records].map(row => JSON.stringify(row)).join("\n");
  if (command === "usage") return JSON.stringify({ task, ...usage(records) }, null, 2);

  const specification = records.find(row => row.phase === "specification" && row.boundary === "start");
  const closed = records.find(row => row.phase === "close" && row.boundary === "mark" && row.outcome === "closed");
  const taskInterval = {
    started_at: specification?.occurred_at ?? null,
    ended_at: closed?.occurred_at ?? null,
    elapsed_ms: specification && closed ? Date.parse(closed.occurred_at) - Date.parse(specification.occurred_at) : null,
  };
  return JSON.stringify({
    task,
    task_interval: taskInterval,
    lifecycle: records.filter(row => row.type === "lifecycle"),
    visits: chronology(records),
    journal_by_round: journal(records),
    codex_coverage: usage(records).coverage,
  }, null, 2);
}
