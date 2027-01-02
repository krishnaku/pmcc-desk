import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { expect, test } from "vitest";

const source = fileURLToPath(new URL("../../", import.meta.url));
const cli = "scripts/task-history/cli.mjs";
const close = ".agents/skills/task/scripts/close-task.sh";
const number = "71.3";
const branch = "task/71.3-recorder-fixture";
const at = minute => `2027-01-01T00:${String(minute).padStart(2, "0")}:00Z`;

function fixture(run) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "pmcc-history-test-")));
  const main = join(directory, "repository with spaces");
  const worktree = join(directory, "task checkout");
  const database = join(directory, "private", "history.sqlite");
  const env = { ...process.env, PMCC_TASK_HISTORY_DB: database };
  delete env.PMCC_TASK_HISTORY_DRY_RUN;
  const git = (...args) => execFileSync("git", args, { cwd: main, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const command = (cwd, args, input) => {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd, env, input, encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr || String(result.error));
    return result.stdout.trim();
  };
  try {
    mkdirSync(main);
    git("init", "-b", "main");
    git("config", "user.email", "history-test@example.invalid");
    git("config", "user.name", "History Test");
    git("config", "commit.gpgsign", "false");
    git("config", "core.hooksPath", "/dev/null");
    for (const path of [cli, "scripts/task-history/hooks.mjs", "scripts/task-history/store.mjs",
      "scripts/task-history/output.mjs", close, ".agents/skills/task/scripts/close-task-files.mjs"]) {
      mkdirSync(join(main, path, ".."), { recursive: true });
      copyFileSync(join(source, path), join(main, path));
    }
    git("add", ".");
    git("commit", "-m", "Disposable recorder fixture");
    git("worktree", "add", "-b", branch, worktree);
    run({ database, directory, main, worktree, env, git, command });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("reconstructs specification, two rounds, review exchanges, and successful closure after worktree removal", { timeout: 25_000 }, () => {
  fixture(({ main, worktree, database, env, git, command }) => {
    const fromMain = (...args) => command(main, args);
    const fromTask = (...args) => command(worktree, args);
    const closeTask = (...args) => spawnSync("sh", [close, number, ...args], { cwd: main, env, encoding: "utf8" });

    expect(closeTask().status).toBe(0); // A dry run before initialization writes nothing.
    expect(fromMain("path")).toBe(database);
    expect(fromTask("path")).toBe(database);
    expect(fromMain("register", "--dry-run", "--key", "fixture", "--title", "Synthetic recorder task")).toBe("");
    expect(existsSync(database)).toBe(false);
    const id = fromMain("register", "--key", "fixture", "--title", "Synthetic recorder task", "--at", at(0));
    expect(fromMain("register", "--key", "fixture", "--title", "Synthetic recorder task")).toBe(id);
    expect(statSync(database).mode & 0o777).toBe(0o600);
    fromTask("number", id, number, "--at", at(1));
    fromMain("number", id, number);
    const event = (phase, boundary, visit, round, minute, outcome) => fromTask(
      "event", number, phase, boundary, "--visit", visit, "--round", String(round), "--at", at(minute),
      ...(outcome ? ["--outcome", outcome] : []),
    );
    const visit = (phase, visitId, round, start, end, outcome) => {
      event(phase, "start", visitId, round, start);
      event(phase, "end", visitId, round, end, outcome);
    };
    event("specification", "end", "specification", 1, 2, "ready");
    visit("implementation", "implement-1", 1, 3, 6, "complete");
    visit("verification", "check-1", 1, 6, 7, "failed");
    visit("implementation", "verify-fix-1", 1, 7, 8, "complete");
    visit("verification", "check-2", 1, 8, 9, "passed");
    visit("code-review", "review-1", 1, 9, 11, "changes-requested");
    const journal = (entry, kind, pass, role, text) => fromTask(
      "journal", number, "--id", entry, "--finding", "F1", "--round", "1", "--kind", kind,
      "--pass", pass, "--role", role, "--summary", text, "--evidence", "fixture.txt",
      "--revision", git("rev-parse", "HEAD"),
    );
    journal("F1", "finding", "review-1", "reviewer", "Preserve the supplied fixture");
    journal("F1-response", "response", "fix-1", "implementer", "Preserved the supplied fixture");
    visit("implementation", "fix-1", 1, 11, 14, "complete");
    visit("verification", "check-3", 1, 14, 15, "passed");
    journal("F1-check", "verification", "check-3", "coordinator", "Checked the preserved fixture");
    visit("code-review", "review-2", 1, 15, 16, "passed");
    journal("F1-resolution", "resolution", "review-2", "reviewer", "Confirmed the correction");
    visit("owner-review", "owner-1", 1, 16, 20, "amendment-requested");
    visit("amendment", "amend-2", 2, 20, 21, "approved");
    visit("implementation", "implement-2", 2, 21, 24, "complete");
    event("verification", "start", "check-open", 2, 24);
    visit("verification", "check-interrupted", 2, 25, 26, "interrupted");
    visit("verification", "check-4", 2, 26, 27, "passed");
    visit("code-review", "review-3", 2, 27, 28, "passed");
    visit("owner-review", "owner-2", 2, 28, 29, "accepted");

    // Commit and merge only inside the disposable repository, then exercise its real cleanup gate.
    writeFileSync(join(worktree, "fixture.txt"), "owner-approved synthetic fixture\n");
    git("-C", worktree, "add", "fixture.txt");
    git("-C", worktree, "commit", "-m", "Synthetic accepted change");
    event("acceptance", "mark", "acceptance", 2, 29, "accepted");
    git("merge", "--ff-only", branch);
    event("merge", "mark", "merge", 2, 30, "observed");
    writeFileSync(join(worktree, "blocked.txt"), "preserve\n");
    const beforePreview = readFileSync(database);
    expect(closeTask().status).toBe(1);
    expect(readFileSync(database)).toEqual(beforePreview);
    expect(closeTask("--apply").status).toBe(1);
    expect(existsSync(join(worktree, "blocked.txt"))).toBe(true);
    const failed = JSON.parse(fromMain("show", number));
    expect(failed.visits).toEqual(expect.arrayContaining([expect.objectContaining({ phase: "close", outcome: "failed" })]));
    expect(failed.task_interval.ended_at).toBeNull();
    rmSync(join(worktree, "blocked.txt"));
    expect(closeTask("--apply").status).toBe(0);
    expect(existsSync(worktree)).toBe(false);
    expect(git("branch", "--list", branch)).toBe("");
    const result = JSON.parse(fromMain("show", number));
    expect(result.task.id).toBe(id);
    expect(result.task_interval).toEqual({
      started_at: "2027-01-01T00:00:00.000Z",
      ended_at: expect.any(String),
      elapsed_ms: expect.any(Number),
    });
    expect(result.lifecycle.filter(row => row.outcome === "numbered")).toHaveLength(1);
    expect(result.lifecycle.filter(row => row.outcome === "closed")).toHaveLength(1);
    expect(result.visits.filter(row => row.phase === "code-review")).toHaveLength(3);
    expect(result.visits.filter(row => row.phase === "owner-review").map(row => row.round)).toEqual([1, 2]);
    expect(result.visits.find(row => row.visit_id === "check-open")).toMatchObject({ ended_at: null, elapsed_ms: null });
    expect(result.visits.find(row => row.visit_id === "check-interrupted")).toMatchObject({ outcome: "interrupted", elapsed_ms: 60000 });
    expect(result.journal_by_round[0].findings.F1.map(row => row.kind)).toEqual(["finding", "response", "verification", "resolution"]);
    const lines = fromMain("export", number, "--format", "jsonl").split("\n").map(JSON.parse);
    expect(lines[0]).toMatchObject({ type: "task", id, number, schema_version: 1 });
    expect(lines[1]).toMatchObject({ task_id: id, occurred_at: "2027-01-01T00:00:00.000Z", recorded_at: expect.any(String) });
  });
});

test("attributes known executions, keeps retries and gaps, and excludes unassociated or private hook input", { timeout: 25_000 }, () => {
  fixture(({ database, main, worktree, command }) => {
    const cliMain = (...args) => command(main, args);
    const id = cliMain("register", "--key", "hooks", "--title", "Synthetic hooks");
    cliMain("number", id, number);
    const send = (hook_event_name, fields = {}) => command(worktree, ["hook"], JSON.stringify({
      hook_event_name, session_id: "main-session", turn_id: "first-turn", ...fields,
    }));
    const noWrites = readFileSync(database);
    send("UserPromptSubmit", { prompt: `PMCC task history: ${number} round 1\nPlease dry run only` });
    send("PreModelRequest", { model: "skip-me" });
    send("PostModelRequest", { session_id: "other-session", token_usage: { total_tokens: 500 } });
    expect(readFileSync(database)).toEqual(noWrites);

    send("UserPromptSubmit", { prompt: `PMCC task history: ${number} round 1 pass implement-1\nPrivate prompt sentinel` });
    cliMain("bind", number, "--session", "main-session", "--turn", "first-turn", "--round", "1",
      "--pass", "implement-1", "--role", "coordinator");
    send("SubagentStart", { agent_id: "child", agent_type: "implementer" });
    const model = {
      session_id: "child-session", turn_id: "child-turn", agent_id: "child",
      model: "fixture-model", model_provider: "fixture-provider", reasoning_effort: "medium",
      request_id: "same-logical-request",
    };
    send("PreModelRequest", { ...model, attempt_number: 1 });
    send("PostModelRequest", { ...model, attempt_number: 1, status: "failed", error: "Private error sentinel" });
    send("PreModelRequest", { ...model, attempt_number: 2 });
    send("PreModelRequest", { ...model, attempt_number: 2 });
    send("PostModelRequest", { ...model, attempt_number: 2, status: "completed", token_usage: {
      input_tokens: 20, cache_write_input_tokens: 3, input_tokens_details: { cached_tokens: 0, private_field: "Private usage sentinel" },
      output_tokens: 7, reasoning_output_tokens: 2, total_tokens: 27,
    } });
    send("PostModelRequest", { ...model, attempt_number: 2, status: "completed" });
    send("PreModelRequest", { ...model, attempt_number: 3 });
    send("SubagentStop", { agent_id: "child", last_assistant_message: "Private transcript sentinel" });

    send("UserPromptSubmit", { session_id: "resumed", turn_id: "new-turn", prompt: `PMCC task history: ${id} round 2\nPrivate resumed prompt` });
    send("PreModelRequest", { session_id: "resumed", turn_id: "new-turn", model: "unknown-role-model" });
    send("PostModelRequest", { session_id: "resumed", turn_id: "new-turn", model: "unknown-role-model",
      event_id: "post-1", status: "completed", token_usage: { total_tokens: 0 } });
    send("PostModelRequest", { session_id: "resumed", turn_id: "new-turn", model: "unknown-role-model",
      event_id: "post-1", status: "completed", token_usage: { total_tokens: 0 } });
    send("Interrupt", { session_id: "resumed", turn_id: "new-turn" });
    send("PostModelRequest", { session_id: "resumed", turn_id: "unrelated-turn", model: "exclude-me" });
    const raw = cliMain("export", number, "--format", "jsonl");
    expect(raw).not.toMatch(/Private|exclude-me|skip-me|other-session/);
    const records = raw.split("\n").map(JSON.parse);
    const child = records.filter(row => row.type === "agent_execution");
    expect(child).toHaveLength(2);
    expect(child[0].execution_id).toEqual(child[1].execution_id);
    expect(records.find(row => row.source_event === "Interrupt")).toMatchObject({ round: 2, session_id: "resumed" });
    const observed = JSON.parse(cliMain("usage", number)).groups;
    const implementer = observed.find(group => group.role === "implementer");
    expect(implementer).toMatchObject({
      paired_attempts: 2, end_observations: 2, ends_without_usage: 1, identifiable_starts_without_end: 1,
      reported_token_sums: { input_tokens: 20, cached_input_tokens: 0, output_tokens: 7, reasoning_output_tokens: 2, total_tokens: 27 },
    });
    expect(implementer.observations[0].end).toMatchObject({ outcome: "failed", source_usage: null, execution_id: child[0].execution_id });
    expect(implementer.observations[1].end.source_usage).toMatchObject({
      cache_write_input_tokens: 3, input_tokens_details: { cached_tokens: 0 },
    });
    expect(observed.find(group => group.role === null)).toMatchObject({
      unidentified_starts: 1, ends_without_start: 1, ends_with_partial_usage: 1, reported_token_sums: { total_tokens: 0 },
    });
  });
});


test("a broad binding enrolls ordinary turns but records nothing for dry-run hooks", { timeout: 25_000 }, () => {
  fixture(({ database, main, worktree, command }) => {
    const id = command(main, ["register", "--key", "dry-run", "--title", "Dry-run fixture"]);
    command(main, ["bind", id, "--session", "dedicated", "--entire-session", "--round", "1",
      "--role", "coordinator"]);
    const send = (event, turn, fields = {}) => command(worktree, ["hook"], JSON.stringify({
      hook_event_name: event, session_id: "dedicated", turn_id: turn, ...fields,
    }));
    const beforeDryRun = readFileSync(database);
    send("UserPromptSubmit", "preview", { prompt: "$task 71.3 dry run only" });
    send("PreModelRequest", "preview", { model: "preview-model", attempt_id: "dry" });
    send("PostModelRequest", "preview", { attempt_id: "dry", token_usage: { total_tokens: 100 } });
    send("Stop", "preview");
    send("PostModelRequest", null, { attempt_id: "missing-turn", token_usage: { total_tokens: 200 } });
    expect(readFileSync(database)).toEqual(beforeDryRun);

    send("UserPromptSubmit", "work", { prompt: "Start the implementation." });
    send("PreModelRequest", "work", { model: "fixture-model", attempt_id: "actual" });
    send("PostModelRequest", "work", { attempt_id: "actual", token_usage: { total_tokens: 5 } });
    const report = JSON.parse(command(main, ["usage", id]));
    expect(report.groups).toMatchObject([{ role: "coordinator", paired_attempts: 1, reported_token_sums: { total_tokens: 5 } }]);
  });
});

test("reused agent IDs preserve separate visits and never extend an ended execution", { timeout: 25_000 }, () => {
  fixture(({ main, worktree, command }) => {
    const id = command(main, ["register", "--key", "visits", "--title", "Agent visits fixture"]);
    const bind = (session, turn, round) => command(main, ["bind", id, "--session", session,
      "--turn", turn, "--round", String(round), "--pass", `implement-${round}`]);
    const send = (event, session, turn, fields = {}) => command(worktree, ["hook"], JSON.stringify({
      hook_event_name: event, session_id: session, turn_id: turn, agent_id: "reused",
      agent_type: "implementer", ...fields,
    }));
    bind("coordinator", "round-one", 1);
    bind("coordinator", "round-two", 2);
    send("SubagentStart", "coordinator", "round-one");
    send("SubagentStart", "coordinator", "round-one");
    send("PreModelRequest", "child-one", "work", { attempt_id: "first" });
    send("SubagentStart", "coordinator", "round-two");
    send("PostModelRequest", "coordinator", "round-two", { attempt_id: "second", status: "completed" });
    send("SubagentStop", "coordinator", "round-two");
    send("SubagentStop", "coordinator", "round-two");
    send("SubagentStop", "coordinator", "round-one");
    send("PostModelRequest", "child-one", "work", { attempt_id: "late", status: "completed" });

    const records = command(main, ["export", id, "--format", "jsonl"]).split("\n").map(JSON.parse);
    const executions = records.filter(row => row.type === "agent_execution");
    const roundOne = executions.filter(row => row.round === 1);
    const roundTwo = executions.filter(row => row.round === 2);
    expect(roundOne.map(row => row.boundary)).toEqual(["start", "end"]);
    expect(roundTwo.map(row => row.boundary)).toEqual(["start", "end"]);
    expect(roundOne[0].execution_id).toBe(roundOne[1].execution_id);
    expect(roundTwo[0].execution_id).toBe(roundTwo[1].execution_id);
    expect(roundOne[0].execution_id).not.toBe(roundTwo[0].execution_id);
    expect(records.filter(row => row.type === "request_boundary")).toMatchObject([
      { round: 1, pass: "implement-1", execution_id: roundOne[0].execution_id },
      { round: 2, pass: "implement-2", execution_id: roundTwo[0].execution_id },
    ]);
  });
});

test("deduplicates post-only usage by response ID within its scope", { timeout: 25_000 }, () => {
  fixture(({ main, worktree, command }) => {
    const id = command(main, ["register", "--key", "responses", "--title", "Post-only usage fixture"]);
    const bind = turn => command(main, ["bind", id, "--session", "session", "--turn", turn,
      "--round", "1", "--role", "coordinator"]);
    bind("turn-one");
    bind("turn-two");
    const post = (turn, response, total, event) => command(worktree, ["hook"], JSON.stringify({
      hook_event_name: "PostModelRequest", session_id: "session", turn_id: turn, model: "fixture-model",
      response_id: response, event_id: event, status: "completed", token_usage: { total_tokens: total },
    }));
    post("turn-one", "response-1", 3, "delivery-1");
    post("turn-one", "response-1", 3, "delivery-2");
    post("turn-one", "response-2", 5);
    post("turn-two", "response-1", 7);
    const report = JSON.parse(command(main, ["usage", id]));
    expect(report.groups).toMatchObject([{
      paired_attempts: 0, end_observations: 3, ends_without_start: 3, reported_token_sums: { total_tokens: 15 },
    }]);
    expect(report.groups[0].observations.every(({ start, end }) => start === null && end.attempt_id === null)).toBe(true);
  });
});


test("resolves one default history path and rejects a symlinked override into a worktree", { timeout: 25_000 }, () => {
  fixture(({ directory, main, worktree, env }) => {
    const run = (cwd, environment) => spawnSync(process.execPath, [cli, "path"], {
      cwd, env: environment, encoding: "utf8",
    });
    const defaultEnv = { ...env };
    delete defaultEnv.PMCC_TASK_HISTORY_DB;
    const mainPath = run(main, defaultEnv);
    const worktreePath = run(worktree, defaultEnv);
    expect(mainPath.status).toBe(0);
    expect(worktreePath.status).toBe(0);
    expect(mainPath.stdout).toBe(worktreePath.stdout);

    const link = join(directory, "alias");
    symlinkSync(worktree, link, "dir");
    const alias = run(main, { ...env, PMCC_TASK_HISTORY_DB: join(link, "nested", "history.sqlite") });
    expect(alias.status).toBe(1);
    expect(alias.stderr).toContain("outside this repository's worktrees");
  });
});


test("a stop replay from an earlier turn leaves the current agent visit open", { timeout: 25_000 }, () => {
  fixture(({ main, worktree, command }) => {
    const id = command(main, ["register", "--key", "late-stop", "--title", "Late stop replay fixture"]);
    for (const turn of ["first", "second"]) {
      command(main, ["bind", id, "--session", "coordinator", "--turn", turn, "--round", "1",
        "--pass", "implement-1"]);
    }
    const send = (event, turn, fields = {}) => command(worktree, ["hook"], JSON.stringify({
      hook_event_name: event, session_id: "coordinator", turn_id: turn, agent_id: "reused",
      agent_type: "implementer", ...fields,
    }));
    send("SubagentStart", "first");
    send("SubagentStop", "first", { event_id: "first-stop" });
    send("SubagentStart", "second");
    send("SubagentStop", "first", { event_id: "first-stop" });
    send("PreModelRequest", "child-work", { session_id: "child", attempt_id: "second-attempt" });
    send("SubagentStop", "second", { event_id: "second-stop" });

    const records = command(main, ["export", id, "--format", "jsonl"]).split("\n").map(JSON.parse);
    const visits = records.filter(row => row.type === "agent_execution");
    expect(visits.map(row => [row.turn_id, row.boundary])).toEqual([
      ["first", "start"], ["first", "end"], ["second", "start"], ["second", "end"],
    ]);
    expect(visits[0].execution_id).toBe(visits[1].execution_id);
    expect(visits[2].execution_id).toBe(visits[3].execution_id);
    expect(visits[0].execution_id).not.toBe(visits[2].execution_id);
    expect(records.find(row => row.type === "request_boundary")).toMatchObject({
      execution_id: visits[2].execution_id, round: 1, pass: "implement-1",
    });
  });
});
