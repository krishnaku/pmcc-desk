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
| Begin specifying a task before it has a task number. Mark its spec ready and assign a number. | One history starts at the first recorded specification milestone and continues under the same ID after numbering. |
| Run the task. Let a check fail and a code review request a change before passing. | The history shows distinct implementation, check and code review passes. Open a finding to see its evidence, the implementer response and the reviewer’s resolution. |
| Leave the task awaiting your review. Request a clarification, amend the spec and resume it in a new session. | The wait and amendment have their own timestamps. The next functional round appears alongside the first. |
| Accept, merge and close the task using the usual workflow. Reopen its history from `main`. | The worktree is gone. The history still shows the specification start, acceptance, merge if observed, and successful close. |
| Inspect model usage for the task. | See observed attempts, role and model when known, request times, token counts and missing observations. Unrelated sessions are excluded. |

**Scope** — This file defines the entire scope of the task. Implement only what it specifies.

## Implementation

Follow the [Task 1.1 recorder design](../design/task-1.1-recorder.md) for runtime, SQLite storage, event attribution and CLI contracts. Use the walkthrough and checks here for acceptance.

Keep the recorder in PMCC development tooling and its data in private local storage shared across project worktrees. Keep the recorder independent of the app and its database. Provide documented local commands to record early specification milestones, inspect a task and export its records in a documented machine-readable format. Keep project workflow rules in the specification workflow and `$task` skill.

<details>
<summary><strong>Lifecycle and review history</strong></summary>

- Assign a stable ID at specification start. Associate the task number once known. Use that ID across commands, sessions and worktrees. Store UTC event timestamps and distinguish when an event happened from when it was recorded if entered later.
- Record specification start and readiness explicitly. Associate subsequent specification turns where possible. Record the start and end or outcome of implementation, verification, code review, owner review and specification amendment. Record acceptance, merge when known, and closure separately. Emit successful closure only after cleanup succeeds.
- Identify each functional round and each implementation, verification or code review pass within it. Record pass outcomes, interruptions and blockers when observed. Preserve open intervals and unknown milestones. Keep overlapping activities distinguishable so elapsed task time can be derived without summing them.
- Add concise decision and evidence summaries to coordinator and agent handoffs. Keep the finding, implementer response, verification and reviewer disposition linked by finding ID. Include applicable spec revision, paths or reviewed Git fingerprint. Preserve previous versions of the discussion when a task resumes.
- Preserve existing checkpoint, code review and close gates. Dry runs make no instrumentation writes. Surface recording failures and incomplete coverage without masking the underlying task outcome.

</details>

<details>
<summary><strong>Codex activity and usage</strong></summary>

- Use the local [Codex hooks](https://learn.chatgpt.com/docs/hooks) for observed subagent activity and model request attempts. Document the required hook trust step. Verify with the installed CLI.
- Associate observed sessions, turns, agents and attempts with the task and pass where the source supports it. Store role, model, provider and reasoning effort when known. Preserve unresolved attribution rather than guessing. Capture attempt boundaries and outcome, including failures and retries when available.
- Preserve input, cached input, output, reasoning output and total token counts when reported. Distinguish missing from zero. Preserve the source breakdown so consumers can avoid double counting. Flag missing boundaries or usage. Report what the CLI could and could not attribute.
- Collect only task-associated metadata and intentional engineering summaries. Exclude raw prompts, transcripts, credentials, brokerage data and tool output. Keep history out of Git and retain it after worktree and branch removal. Ensure repeated hook delivery or retrying a workflow action does not duplicate a milestone or count the same observed attempt twice when identity is available.

</details>

Price tables, billing estimates, dashboards and Presence Calculus analysis are deferred. The export must let a consumer reconstruct intervals from specification start through close and individual visits to phases, including open visits.

## Checks before handoff

- [ ] Run the walkthrough on a disposable repository. Show one history after cleanup and reconcile its timeline against the observed workflow. Include both a functional amendment and a code review correction.
- [ ] Exercise task numbering after registration, resume across sessions, duplicate delivery where identifiable, failed cleanup, dry run, interrupted or incomplete records, and exclusion of unrelated activity.
- [ ] Use deterministic fixtures to check phase boundaries, attempt attribution, retries and missing usage. Run a small live Codex smoke test and report the actual hook fields and attribution observed. If hook trust or runtime access prevents a live check, report the gap explicitly.
- [ ] Document the commands, data location, trust setup, export fields and coverage limitations. Run `npm run review:check` and follow the independent review process in AGENTS.md.
