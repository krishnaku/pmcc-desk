---
implementer:
  model: gpt-6.2-sol
  reasoning_effort: medium
reviewer:
  model: gpt-6.3-astra
  reasoning_effort: high
---

# 1.1 · Record task history

**Goal** — After a task closes, recover its timeline, the decisions and findings from each review cycle, and observed model token usage. Use the records later to measure how long tasks spend in each phase.

**Start with** Task 1.0 merged and a trusted local Codex project. Use a disposable repository and synthetic task to verify the full lifecycle. Task 1.1 itself is the bootstrap run and may have gaps before the recorder is available.

## Try it locally

| Action | What you should see |
| --- | --- |
| Run `$task new 71.1` in the disposable repository. | The command registers task 71.1, creates an empty spec at its final filename and opens the specification stage. Repeating it preserves the same history ID, timestamp and spec contents. |
| Complete and commit the spec, then run `$task start 71.1`. | The successful start ends specification and begins implementation on the same history. A blocked start leaves specification open. |
| Let a check fail and a code review request a change before passing. | The history shows distinct implementation, check and code review passes. Open a finding to see its evidence, the implementer response and the reviewer’s resolution. |
| Leave the task awaiting your review. Request a clarification, amend the spec and resume it in a new session. | The wait and amendment have their own timestamps. The next functional round appears alongside the first. |
| Accept, merge and close the task using the usual workflow. Reopen its history from `main`. | The worktree is gone. The history still shows the specification start, acceptance, merge if observed, and successful close. |
| Inspect model usage for the task. | See observed attempts, role and model when known, request times, token counts and missing observations. Unrelated sessions are excluded. |

**Scope** — This file defines the entire scope of the task. Implement only what it specifies.

## Functional review

### Review 1 — Record history through the task commands

Use `$task new <number>` to open a numbered task and its spec. Use `$task start <number>` when the spec is ready. In a disposable repository, run through start, resume in a new session, acceptance and close using the task commands. Confirm one history records the specification and workflow milestones without manual registration, recording commands or prompt markers.

## Implementation

Follow the [Task 1.1 recorder design](../design/task-1.1-recorder.md) for runtime, SQLite storage, event attribution and CLI contracts. Use the walkthrough and checks here for acceptance.

Keep the recorder in PMCC development tooling and its data in private local storage shared across project worktrees. Keep the recorder independent of the app and its database. Provide documented local commands to inspect a task and export its records in a documented machine-readable format. Use the `$task` skill as the owner-facing task API. Keep recorder write commands available for the workflow to call internally.

<details>
<summary><strong>Lifecycle and review history</strong></summary>

- `$task new <number>` registers the exact task number with a stable ID, creates an empty `specs/tasks/Task-<number>-<slug>.md` in the main checkout and opens specification. Use the agreed task title to choose the final lowercase, hyphenated slug. Ask for the title if it is missing before registering or creating the file. Reuse the same record on retry and preserve any existing specification.
- `$task start <number>` and the existing numbered start forms use the registered task. After normal preflight succeeds and implementation begins, close specification and open implementation. A blocked start must not record readiness or close specification. Adopt tasks that predate the recorder with a bootstrap record that preserves unknown milestones.
- Have the task commands record their own lifecycle events. Start and resume record the implementation, verification, independent review, owner review and amendment phases as they occur. Accept records acceptance after the verified checkpoint. Close records successful closure after cleanup and records a merge when it can verify that one occurred. Store timestamps in UTC and distinguish occurrence time from recording time.
- Identify each functional round and each implementation, verification or code review pass within it. Record pass outcomes, interruptions and blockers when observed. Preserve open intervals and unknown milestones. Keep overlapping activities distinguishable so elapsed task time can be derived without summing them.
- Add concise decision and evidence summaries to coordinator and agent handoffs. Keep the finding, implementer response, verification and reviewer disposition linked by finding ID. Include applicable spec revision, paths or reviewed Git fingerprint. Preserve previous versions of the discussion when a task resumes.
- Preserve existing checkpoint, code review and close gates. Dry runs make no instrumentation writes. Surface recording failures and incomplete coverage without masking the underlying task outcome.

</details>

<details>
<summary><strong>Codex activity and usage</strong></summary>

- Use the local [Codex hooks](https://learn.chatgpt.com/docs/hooks) for observed subagent activity and model request attempts. Document the required hook trust step. Verify with the installed CLI.
- Use the task number and the runtime identifiers available to the task commands to associate task-related turns when each command runs, including resume in another session. Normal use requires neither a manual binding command nor a prompt marker. Preserve an attribution gap if the runtime cannot supply a reliable link. Associate observed agents and attempts with their task and pass where the source supports it. Store role, model, provider and reasoning effort when known. Preserve unresolved attribution rather than guessing. Capture attempt boundaries and outcome, including failures and retries when available.
- Preserve input, cached input, output, reasoning output and total token counts when reported. Distinguish missing from zero. Preserve the source breakdown so consumers can avoid double counting. Flag missing boundaries or usage. Report what the CLI could and could not attribute.
- Collect only task-associated metadata and intentional engineering summaries. Exclude raw prompts, transcripts, credentials, brokerage data and tool output. Keep history out of Git and retain it after worktree and branch removal. Ensure repeated hook delivery or retrying a workflow action does not duplicate a milestone or count the same observed attempt twice when identity is available.

</details>

Price tables, billing estimates, dashboards and Presence Calculus analysis are deferred. The export must let a consumer reconstruct intervals from specification start through close and individual visits to phases, including open visits.

## Checks before handoff

- [ ] Run the walkthrough on a disposable repository. Show one history after cleanup and reconcile its timeline against the observed workflow. Include both a functional amendment and a code review correction.
- [ ] Verify that `new` creates one numbered history and one empty spec at its final filename, retries preserve the spec and start time, blocked start leaves specification open, and successful start closes it exactly once. Exercise resume across sessions, duplicate delivery where identifiable, failed cleanup, dry runs, interrupted or incomplete records, and exclusion of unrelated activity. Drive the walkthrough with task commands and confirm that recording and supported attribution require no manual recorder writes or prompt markers.
- [ ] Use deterministic fixtures to check phase boundaries, attempt attribution, retries and missing usage. Run a small live Codex smoke test and report the actual hook fields and attribution observed. If hook trust or runtime access prevents a live check, report the gap explicitly.
- [ ] Document the commands, data location, trust setup, export fields and coverage limitations. Run `npm run review:check` and follow the independent review process in AGENTS.md.
