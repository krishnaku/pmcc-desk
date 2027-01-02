import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { env } from "node:process";
import { DatabaseSync } from "node:sqlite";

export function key(...parts) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export function historyPath() {
  const git = (...args) => execFileSync("git", ["rev-parse", ...args], { encoding: "utf8" }).trim();
  const common = realpathSync(git("--path-format=absolute", "--git-common-dir"));
  if (env.PMCC_TASK_HISTORY_DB !== undefined) {
    const path = env.PMCC_TASK_HISTORY_DB;
    if (!isAbsolute(path)) throw new Error("PMCC_TASK_HISTORY_DB must be an absolute scratch path");
    const parent = dirname(path);
    // Resolve the existing part so a symlink cannot redirect the database into a checkout.
    let ancestor = parent;
    while (!existsSync(ancestor)) ancestor = dirname(ancestor);
    const target = join(realpathSync(ancestor), path.slice(ancestor.length));
    for (const entry of execFileSync("git", ["worktree", "list", "--porcelain", "-z"], { encoding: "utf8" }).split("\0")) {
      if (!entry.startsWith("worktree ")) continue;
      const listed = entry.slice("worktree ".length);
      const checkout = existsSync(listed) ? realpathSync(listed) : listed;
      if (target === checkout || target.startsWith(checkout + "/")) {
        throw new Error("Use a scratch database outside this repository's worktrees");
      }
    }
    if (target === common || target.startsWith(common + "/")) {
      throw new Error("Use a scratch database outside this repository's Git common directory");
    }
    return target;
  }
  return join(homedir(), "Library", "Application Support", "PMCC Desk", "task-history", key(common), "history.sqlite");
}

export function openHistory(path, { create = false, readOnly = false } = {}) {
  if (create && !existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    try {
      closeSync(openSync(path, "wx", 0o600));
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  if (!existsSync(path)) return null;
  const info = lstatSync(path);
  if (!info.isFile() || (info.mode & 0o077)) throw new Error("History database must be a private regular file (0600)");
  const db = new DatabaseSync(path, { readOnly });
  try {
    db.exec("PRAGMA busy_timeout = 2000; PRAGMA foreign_keys = ON");
    if (create) db.exec(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        registration_key TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        number TEXT UNIQUE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS records (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id),
        type TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        data TEXT NOT NULL CHECK (json_valid(data))
      ) STRICT;
      CREATE INDEX IF NOT EXISTS task_records ON records(task_id, occurred_at, type);
      CREATE TABLE IF NOT EXISTS bindings (
        session_id TEXT NOT NULL,
        turn_id TEXT NOT NULL,
        task_id TEXT NOT NULL REFERENCES tasks(id),
        round INTEGER,
        pass TEXT,
        role TEXT,
        model TEXT,
        provider TEXT,
        reasoning_effort TEXT,
        PRIMARY KEY (session_id, turn_id)
      ) STRICT;
    `);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function transaction(db, callback) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = callback();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function taskRound(db, taskId) {
  return db.prepare("SELECT max(json_extract(data, '$.round')) AS round FROM records WHERE task_id = ?").get(taskId).round ?? 1;
}

export function reserveNumberedTask(db, number, title) {
  let task = db.prepare("SELECT id, title, number FROM tasks WHERE number = ?").get(number);
  if (!task) {
    const id = randomUUID();
    db.prepare("INSERT INTO tasks (id, registration_key, title, number) VALUES (?, ?, ?, ?)")
      .run(id, "task-command:" + id, title, number);
    task = taskFor(db, id);
  }
  return task;
}

export function taskFor(db, reference) {
  const task = db.prepare("SELECT id, title, number FROM tasks WHERE id = ? OR number = ?").get(reference, reference);
  if (!task) throw new Error("Task history not found. Register specification start first or document a bootstrap gap.");
  return task;
}

export function taskRegistration(db, registrationKey, title, time, revision, bootstrap) {
  let task = db.prepare("SELECT id, title, number FROM tasks WHERE registration_key = ?").get(registrationKey);
  if (task && task.title !== title) throw new Error("Registration key already belongs to a different title");
  if (!task) {
    const id = randomUUID();
    db.prepare("INSERT INTO tasks (id, registration_key, title) VALUES (?, ?, ?)").run(id, registrationKey, title);
    task = taskFor(db, id);
  }
  const boundary = bootstrap ? "mark" : "start";
  addRecord(db, task.id, "lifecycle", key(task.id, "specification", 1, "specification", boundary), time, {
    phase: "specification", boundary, round: 1, visit_id: "specification",
    outcome: bootstrap ? "start-unobserved" : null, revision,
  });
  return task;
}

export function addRecord(db, taskId, type, id, time, data, repeat = false) {
  const raw = JSON.stringify(data);
  const result = db.prepare(`
    INSERT INTO records (id, task_id, type, occurred_at, recorded_at, data)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `).run(id, taskId, type, time, new Date().toISOString(), raw);
  if (!result.changes && !repeat) {
    const previous = db.prepare("SELECT task_id, type, data FROM records WHERE id = ?").get(id);
    if (previous.task_id !== taskId || previous.type !== type || previous.data !== raw) {
      throw new Error("Operation identity already has different metadata. Use a distinct visit or operation ID.");
    }
  }
  return id;
}

export function recordsFor(db, taskId) {
  return db.prepare(`
    SELECT id, task_id, type, occurred_at, recorded_at, data
    FROM records WHERE task_id = ? ORDER BY occurred_at, rowid
  `).all(taskId).map(({ data, ...record }) => ({ ...record, ...JSON.parse(data) }));
}
