import { readFileSync } from "node:fs";
import process from "node:process";
import { parseArgs } from "node:util";
import { identifier, recordHook } from "./hooks.mjs";
import { historyOutput } from "./output.mjs";
import { addRecord, historyPath, key, openHistory, taskFor, taskRegistration, transaction } from "./store.mjs";

const flags = {
  register: "key title at revision bootstrap",
  number: "at",
  event: "visit round at outcome revision",
  journal: "id kind finding round pass role summary evidence revision at",
  bind: "session turn entire-session round pass role model provider effort",
  unbind: "session turn entire-session",
  export: "format",
  show: "",
  usage: "",
  path: "",
  hook: "",
};
const phases = new Set([
  "specification", "implementation", "verification", "code-review", "owner-review", "amendment",
  "acceptance", "merge", "close",
]);
const milestones = { acceptance: "accepted", merge: "observed", close: "closed" };
const kinds = new Set(["decision", "finding", "response", "verification", "resolution"]);
const readCommands = new Set(["show", "usage", "export"]);
const bools = new Set(["bootstrap", "dry-run", "entire-session"]);

function requireValue(value, message) {
  if (!value) throw new Error(message);
  return value;
}

function tagged(value, name) {
  return requireValue(identifier(value), `Expected an identifier for ${name}`);
}

function summary(value, name, limit) {
  const text = value?.trim();
  if (!text || text.length > limit || /[\r\n]/.test(text)) throw new Error(`Expected a one-line ${name} up to ${limit} characters`);
  return text;
}

function roundNumber(value) {
  if (!/^[1-9]\d*$/.test(value ?? "") || !Number.isSafeInteger(Number(value))) {
    throw new Error("Expected a positive functional round number");
  }
  return Number(value);
}

function timestamp(value) {
  if (value === undefined) return new Date().toISOString();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new Error("Expected an ISO-8601 time with a timezone");
  }
  return new Date(value).toISOString();
}

function readOptions(command, args) {
  if (!Object.hasOwn(flags, command)) throw new Error("Expected register, number, event, journal, bind, unbind, show, usage, export, path or hook");
  const options = Object.fromEntries(
    [...flags[command].split(" ").filter(Boolean), "dry-run"].map(name => [
      name, { type: bools.has(name) ? "boolean" : "string" },
    ]),
  );
  return parseArgs({ args, allowPositionals: true, options });
}

function lifecycle(db, task, phase, boundary, values, time, revision) {
  if (!phases.has(phase)) throw new Error("Unknown lifecycle phase");
  if (!["start", "end", "mark"].includes(boundary)) throw new Error("Expected start, end or mark");
  const round = phase === "close" && values.round === undefined
    ? db.prepare("SELECT max(json_extract(data, '$.round')) AS round FROM records WHERE task_id = ?").get(task.id).round ?? 1
    : roundNumber(values.round ?? "1");
  const visit = tagged(values.visit ?? (phase === "specification" ? "specification" : undefined), "--visit");
  const outcome = values.outcome === undefined ? null : tagged(values.outcome, "--outcome");
  if (boundary === "end" && !outcome) throw new Error("End observations require --outcome");
  if (boundary === "start" && outcome) throw new Error("Start observations cannot have an outcome");
  if (boundary === "mark" && (!Object.hasOwn(milestones, phase) || outcome !== milestones[phase])) {
    throw new Error("Expected a supported acceptance, merge or close milestone");
  }
  if (boundary === "mark" && visit !== phase) throw new Error("Use the phase name as the milestone visit ID");
  const identity = [task.id, phase, round, visit];
  const opposite = boundary === "start" ? "end" : "start";
  const previous = db.prepare("SELECT occurred_at FROM records WHERE id = ?").get(key(...identity, opposite));
  if (boundary !== "mark" && previous && (boundary === "start" ? time > previous.occurred_at : time < previous.occurred_at)) {
    const replay = db.prepare("SELECT id FROM records WHERE id = ?").get(key(...identity, boundary));
    if (!replay) throw new Error("A visit cannot end before it starts");
  }
  return addRecord(db, task.id, "lifecycle", key(...identity, boundary), time, {
    phase, boundary, round, visit_id: visit, outcome, revision,
  });
}

function journal(db, task, values, time, revision) {
  const round = roundNumber(values.round);
  const id = tagged(values.id, "--id");
  const kind = values.kind;
  if (!kinds.has(kind)) throw new Error("Unknown journal entry kind");
  const finding = kind === "decision" ? null : tagged(values.finding, "--finding");
  if (kind === "finding" && id !== finding) throw new Error("A finding's entry ID must match its finding ID");
  if (finding && kind !== "finding") {
    const parent = db.prepare("SELECT data FROM records WHERE id = ?").get(key(task.id, "journal", round, finding));
    if (!parent || JSON.parse(parent.data).kind !== "finding") throw new Error("The original finding does not exist in this round");
  }
  return addRecord(db, task.id, "journal", key(task.id, "journal", round, id), time, {
    round,
    pass: values.pass === undefined ? null : tagged(values.pass, "--pass"),
    entry_id: id,
    finding_id: finding,
    kind,
    role: tagged(values.role, "--role"),
    summary: summary(values.summary, "summary", 500),
    evidence: values.evidence === undefined ? null : summary(values.evidence, "evidence", 1000),
    revision,
  });
}

function scope(values) {
  const session = tagged(values.session ?? process.env.CODEX_THREAD_ID, "--session");
  if (Boolean(values.turn) === Boolean(values["entire-session"])) {
    throw new Error("Supply --turn or explicitly opt in to --entire-session");
  }
  return [session, values.turn ? tagged(values.turn, "--turn") : ""];
}

function updateBinding(db, task, values, remove) {
  const [session, turn] = scope(values);
  const previous = db.prepare("SELECT task_id FROM bindings WHERE session_id = ? AND turn_id = ?").get(session, turn);
  if (previous && previous.task_id !== task.id) throw new Error("This Codex scope is bound to a different task");
  if (remove) return db.prepare("DELETE FROM bindings WHERE session_id = ? AND turn_id = ?").run(session, turn).changes;
  const optional = name => values[name] === undefined ? null : tagged(values[name], `--${name}`);
  db.prepare(`
    INSERT INTO bindings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (session_id, turn_id) DO UPDATE SET
      round = excluded.round, pass = excluded.pass, role = excluded.role,
      model = excluded.model, provider = excluded.provider, reasoning_effort = excluded.reasoning_effort
  `).run(session, turn, task.id, roundNumber(values.round), optional("pass"), optional("role"), optional("model"),
    optional("provider"), optional("effort"));
  return task.id;
}

function operate(db, command, args, values) {
  const time = timestamp(values.at);
  const revision = values.revision === undefined ? null : tagged(values.revision, "--revision");
  if (command === "register") {
    const registrationKey = tagged(values.key, "--key");
    const title = summary(values.title, "title", 160);
    return taskRegistration(db, registrationKey, title, time, revision, values.bootstrap ?? false).id;
  }
  const task = taskFor(db, args[0]);
  if (command === "number") {
    const number = args[1];
    if (!/^\d+(\.\d+)*$/.test(number)) throw new Error("Expected a formal task number such as 1.1");
    if (task.number && task.number !== number) throw new Error("Task already has a different formal number");
    db.prepare("UPDATE tasks SET number = ? WHERE id = ?").run(number, task.id);
    return addRecord(db, task.id, "lifecycle", key(task.id, "number"), time, {
      phase: "specification", boundary: "mark", round: 1, visit_id: "specification", outcome: "numbered", number,
    });
  }
  if (command === "event") return lifecycle(db, task, args[1], args[2], values, time, revision);
  if (command === "journal") return journal(db, task, values, time, revision);
  return updateBinding(db, task, values, command === "unbind");
}

function hook() {
  if (process.env.PMCC_TASK_HISTORY_DRY_RUN === "1") return;
  const received = new Date().toISOString();
  const payload = JSON.parse(readFileSync(0, "utf8"));
  const db = openHistory(historyPath());
  if (!db) return;
  try {
    transaction(db, () => recordHook(db, payload, received));
  } finally {
    db.close();
  }
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  const { positionals, values } = readOptions(command, args);
  const expected = { register: 0, number: 2, event: 3, path: 0, hook: 0 };
  if (positionals.length !== (expected[command] ?? 1)) throw new Error("Unexpected positional arguments. See the task history documentation.");
  if (values["dry-run"] || process.env.PMCC_TASK_HISTORY_DRY_RUN === "1") return;
  if (command === "hook") return hook();
  const path = historyPath();
  if (command === "path") {
    process.stdout.write(path + "\n");
    return;
  }
  if (command === "export" && values.format !== "jsonl") throw new Error("Use export <task> --format jsonl");
  const readOnly = readCommands.has(command);
  const db = openHistory(path, { create: command === "register", readOnly });
  if (!db) throw new Error("No task history database exists. Register specification start first.");
  try {
    const output = readOnly
      ? historyOutput(db, taskFor(db, positionals[0]), command)
      : transaction(db, () => operate(db, command, positionals, values));
    process.stdout.write(output + "\n");
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  // Never echo errors containing arbitrary hook input. A hook failure must be diagnostic,
  // with no blocking decision or hook output that can steer the next turn.
  const isHook = process.argv[2] === "hook";
  const detail = isHook ? "Codex observation was not recorded" : error.message;
  process.stderr.write(`Task history: ${detail}\n`);
  process.exitCode = 1;
}
