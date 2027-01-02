---
name: task
description: Create, start, resume, accept or close a PMCC Desk task by number. Open a task specification, run independent review and verified checkpoints, or clean up a merged worktree.
---

# Execute one PMCC Desk task

The primary agent coordinates. Assigned agents perform only their role.

| Command | Action |
| --- | --- |
| `$task new 1.1` | Register the numbered task and create its empty spec on main. |
| `$task start 1.1` or `$task 1.1` | Start an approved task. For an active task, report its status and next command. Never implicitly checkpoint. |
| `$task 1.1 resume` | Verify the last PASS, checkpoint the implementation and approved amendments separately, then implement the next round. |
| `$task 1.1 resume --include-owner-edits` | Submit in-scope owner edits in the task worktree for fresh checks and independent review. Return for functional acceptance before checkpointing those edits. |
| `$task 1.1 accept` | Verify and checkpoint the final reviewed implementation, then mark the task accepted. |
| `$task 1.1 close` | Remove the merged task’s worktree and local branch after checking its files. |
| Any command with `dry run only` | Report the preflight, checkout, spec, model settings, expected checkpoints and blockers. No writes, staging, commits or delegation. |

## Open a specification

For `new <number>`, use the title already agreed with the owner. Ask for it if unclear. From main run `node scripts/task-history/cli.mjs new <number> --title "<agreed title>"`. It returns the stable ID and final spec path. Repeat with the same title if interrupted. Preserve existing spec contents. Leave the empty file for specification work. A dry run checks the number, title and existing spec paths without invoking the write operation.

## Close a merged task

Handle `close` before the implementation steps. From the main checkout run `sh .agents/skills/task/scripts/close-task.sh <number>` to verify the target, merge and worktree state. A dry run ends there.

A direct `$task <number> close` authorizes local cleanup of that task. If the preview passes, rerun the script with `--apply` and report the result. On failure report the blocker and preserve the worktree. The script can discard allowlisted ignored databases, IDE files and build artifacts. Other untracked files must match committed main at the same path. Preserve tracked changes and unexpected files. Never force removal, delete remote branches or start implementation as part of closing.

## Resolve the task

1. Read the coordinator’s repository `AGENTS.md`. Use task numbers literally, including every digit. If unclear, list available tasks and ask which to run. Questions and requests to record feedback alone never start implementation.
2. Check clean main as described below. For a new task resolve exactly one `specs/tasks/Task-<number>-<slug>.md` on main. Check for an existing task branch first. If a branch exists without an accessible checkout, report BLOCKED.
3. For resume or accept, run `sh .agents/skills/task/scripts/resolve-resume.sh <number>` from the coordinator checkout. Use the returned worktree and spec paths, including local edits. Stop on missing or ambiguous results. Verify the actual branch, original base from the prior handoff or branch creation reflog, and prior work. Never substitute today’s main tip for the original base.
4. Read the full selected spec including collapsed sections. Check prerequisites and local changes. Announce the goal and verification steps. A direct start or resume command authorizes local execution.

## Functional review

- Keep the task open after code review. For owner feedback, follow **Functional review** in the coordinator’s `AGENTS.md`. Edit the task worktree only. Preserve earlier rounds, all implementation changes and unrelated edits.
- On resume, read the current requirements, review entries and acceptance checks from the worktree. Include owner changes made directly to the spec, even without a review heading. Reconcile them with prior findings and the original scope. Ask only about genuine conflicts. Record new feedback supplied with a resume request before delegating.
- Send the current spec path, amendments, previous findings and regression expectations to both agents. Use the coordinator’s current role instructions explicitly if the worktree predates this workflow. A prior PASS covers only its recorded tree. Pending amendments require a new round before acceptance.
- On resume, if already awaiting acceptance with no new requirements, outstanding findings or changed files since the reviewed snapshot, return the walkthrough. Never invent changes. If evidence is missing, reverify before claiming PASS.

### Review owner edits

`resume --include-owner-edits` applies to Task 1.0 and later. The command authorizes review of in-scope edits the owner made directly to code, tests, configuration or specs after the last PASS. Plain `resume` still uses the specification amendment path.

1. Run the required main and branch checks. Verify the saved PASS against the prior handoff and confirm the task, branch, original base and reviewed HEAD. Require the current HEAD to match and the real index to be clean. Block on missing or conflicting evidence.
2. Inspect changes against the saved reviewed tree, including untracked files and deletions. Summarize the intent and paths. Block on unrelated work, private data, scope conflicts or unclear ownership of changes. Preserve all edits. If there is no delta, return the existing functional review status. For `dry run only`, report the delta and stop before capturing a tree or writing anything.
3. Record the intent and verification steps in the task's next numbered functional review entry. Update requirements and acceptance criteria when behavior changes. A refactor needs only a review note and verification steps.
4. Use the existing HEAD as the round start and the saved PASS tree as the comparison point. This round starts with the owner edits in place and skips the clean task worktree and checkpoint steps of plain resume. Give the implementer the exact expected starting changes, including the review note, and the recorded scope. For this mode, checking that starting state replaces the implementer role's clean task worktree check. Preserve the edits and make only in-scope corrections needed for the checks or review.
5. Capture the candidate using the existing disposable-index procedure with explicit paths for the full change from HEAD. Run `npm run review:check` and task-specific checks. Verify the candidate before review and after PASS. Have the independent reviewer inspect both the delta from the previous PASS and the full change from the original base, plus the last implementation checkpoint if applicable.
6. Save the new PASS against the exact candidate and keep the previous PASS identifiers in its record. Report **Awaiting functional review**. Leave the candidate unstaged and uncommitted. A later plain `resume` or `accept` uses the new PASS for its normal checkpoint steps on Task 1.1 onward. Task 1.0 continues without automatic commits. Acceptance always requires an exact match.

## Select agents before creating a branch

Read the approved task’s opening YAML frontmatter. Resolve `implementer` and `reviewer` independently using the role defaults in the repository’s `AGENTS.md` when a role is omitted. Each supplied role must have both `model` and `reasoning_effort`. Leave the coordinator unchanged.

- Check both pairs against the session’s available agent models and supported efforts. Report the resolved pairs, including in dry runs. If a selection is malformed, unavailable or cannot be honored, report BLOCKED with the role and reason. Do not silently substitute models.
- On every spawn pass the resolved `model` and `reasoning_effort` as actual spawn parameters. For tools with `fork_turns`, use `fork_turns="none"` to allow overrides. Send the agent its role instructions, absolute working directory, task and AGENTS.md paths, base revision, assigned branch and handoff evidence explicitly because it has no prior conversation.
- Use the same pair for each role through fixes and re-review. When resuming, reuse an agent only if its settings match. Otherwise spawn a new agent with the prior findings and check results. Include both pairs in the completion report.

## Required main and task branch checks

1. Before starting, resuming or accepting a task, run `sh .agents/skills/task/scripts/check-main.sh`. This includes dry runs. Require a checked-out local `main` at a valid commit with no staged, unstaged or nonignored untracked changes. On failure report BLOCKED and the reason. Do not create a branch or worktree, start implementation, stash, reset, commit or copy pending inputs to bypass the check.
2. Keep `main` checked out. For a new task record the returned commit and use `git worktree add -b <assigned-branch> <new-path> <commit>` with a dedicated branch named `task/<number>-<slug>`, for example `task/1.0-brokerage-accounts`. For a resumed task verify the existing checkout and original base. A dry run only reports the preflight and proposed checkout.
3. From the task checkout run `sh .agents/skills/task/scripts/check-branch.sh <number> <assigned-branch>` before delegating. It rechecks main and validates the task branch. Pass both agents the verified branch name and absolute checkout path. Repeat before each implementation, correction and review pass. On failure pause work and preserve both checkouts.

## Local checkpoints

Applies from Task 1.1 onward. Task 1.0 keeps its previous workflow with no automatic commits. Only explicit `resume` and `accept` authorize local task-branch commits. Leave implementation and spec edits **unstaged and uncommitted** during functional review. Never push, publish, merge or remove a checkout automatically.

### Record a reviewed fingerprint

1. Before implementation record the original task base and round start HEAD. Start each new round clean unless using [the owner edits path](#review-owner-edits). Keep the same baseline for reviewer-requested fixes. Run the branch checks and use the assigned task root for every command below.
2. Inspect the exact paths, including new files and deletions. Exclude private data and block unrelated work. Use `sh .agents/skills/task/scripts/review-tree.sh capture <paths...>` with explicit repository-relative file paths. It prints HEAD and a Git tree ID using a disposable index. Never stage changes in the real index during review.
3. Bind passing checks to this fingerprint. Run `sh .agents/skills/task/scripts/review-tree.sh verify <head> <tree>` after testing, before review and again after PASS. The reviewer must name that same HEAD and tree. If content changes, repeat checks and review. Never regenerate a fingerprint to bypass a mismatch.
4. Save the PASS evidence in the worktree-private file returned by `git rev-parse --git-path pmcc-task-review.json`. Record task, branch, original base, round, previous checkpoint, reviewed HEAD, tree, changed paths, check results and reviewer verdict. Report HEAD and tree in the chat handoff as a second reference. Do not store file contents. Keep the real index and worktree unchanged.

### On plain resume or accept

1. Resolve the existing worktree and verify clean main, assigned branch, task identity, baseline, PASS evidence and matching handoff. Do not trust a missing or conflicting record. If interrupted before PASS, resume only the known unfinished round with checks and review, without committing it. Never accept an unfinished round.
2. Run `sh .agents/skills/task/scripts/review-tree.sh verify <head> <tree>` against the saved values. For **resume only**, append the exact owner-approved Markdown amendment paths under `specs/` after inspecting their diffs against the reviewed tree. The returned tree then includes those amendments. Confirm its diff against the reviewed tree contains only the approved changes. For **accept**, allow no exceptions. Pending amendments require resume.
3. Block on unexpected changes, moved HEAD, staged files, unrelated paths, missing objects or invalid evidence. Preserve all work and report the differences. For in-scope direct owner edits, point to `resume --include-owner-edits` for fresh checks and independent review before any checkpoint. Do not discard or silently include edits.
4. Immediately before each commit repeat the branch check and fingerprint verification. Stage only the explicit changed paths from the approved tree with `git restore --source=<tree> --staged -- <paths...>`. This preserves working files, including later edits to a reviewed spec. Require `git write-tree` to equal the intended tree, HEAD to equal the expected parent and `git diff --cached --check` to pass. Inspect the staged diff. Never amend, reset, stash, bypass hooks or create empty commits.
5. Commit the reviewed implementation first as `Task <number> - <summary>`. Confirm the parent and tree with `git rev-parse HEAD^ HEAD^{tree}`. Record the SHA. If this is a resume with amendments, verify the new HEAD against the saved implementation tree plus the approved spec paths. Require the result to equal the previously verified amended tree. Commit only that delta as `Task <number> review <round> - amend specification` and verify its parent and tree too.
6. Require `git status --porcelain --untracked-files=all` to be empty. Record verified SHAs and checkpoint state in the private receipt. On partial failure report BLOCKED, preserve the current state and verify any existing commits before retrying. Never duplicate a checkpoint. If the reviewed tree already equals HEAD’s tree, reuse HEAD.
7. **Resume** starts the next round at the clean checkpoint HEAD. **Accept** marks the verified revision accepted in the receipt, reports its SHA and ends without another implementation round. Repeated acceptance of that exact unchanged revision is a no-op.

## Record task history

The coordinator runs the recorder calls below as part of the task command. The owner uses the task commands and does not need to record or bind anything separately. Run the internal calls with `node scripts/task-history/cli.mjs` from the appropriate project root. Use the task number, exact phase, actual round and a distinct visit ID per pass. Skip all recorder calls in a dry run. Report recorder failures and missing observations separately from the task result. [Task history guide](../../../specs/design/task-history-usage.md)

1. On a successful new start, after the normal preflight and branch checks, invoke `start <number> --branch <branch> --revision <round-start-sha> --visit <implementation-pass>` as implementation begins. This closes specification and opens implementation together. If preflight blocks or a start only reports existing status, do not close specification.
2. On a real resume, run `resume <number> --branch <branch> --revision <round-start-sha> --round <round> --visit <implementation-pass>` as the next implementation pass begins, after applicable checkpoint and clean-tree checks. This also handles an interrupted round using that round and its current or next pass ID. A no-op resume emits no pass.
3. Record the outcome of implementation and each subsequent pass with `event <number> <phase> end --round <round> --visit <pass> --outcome <outcome>`. Before each verification, review, or additional implementation pass, run the corresponding `event ... start`. Record failures, interruptions and blockers as observed. Use `--at` for observed times entered afterward, and leave unknown boundaries open. Include `--revision` when a spec revision or reviewed tree is known.
4. Start the owner-review visit after independent PASS. End it when feedback or acceptance is observed. Start and end amendment in the applicable new round when working on an approved specification change, including feedback handled before a resume. Save linked findings, responses, test references, and reviewer dispositions using the internal `journal` call at handoff. Use concise intentional summaries and preserve earlier exchanges.
5. After the verified acceptance checkpoint, invoke `accept <number> --branch <branch> --revision <accepted-sha> --round <round>`. The close script records verified merge and cleanup. Start, resume, accept and verified merge adopt a preexisting unregistered task with an explicit bootstrap gap.
6. Trusted hooks recognize the owner's task command on the first prompt line and associate its exact observed turn when the task already exists. The internal calls use session and turn identifiers when the runtime exposes both. Never bind an entire shared session as a substitute. Surface any gaps.

## Coordinate the work

Follow `AGENTS.md` and the selected task file. Never copy credentials, private exports or databases.

- Delegate implementation using `.codex/agents/implementer.toml`. Supply absolute checkout and spec paths, original base, round start SHA, scope and regression requirements.
- Require passing `npm run review:check` and task-specific checks on the fingerprinted changes. Return failures to the implementer. Freeze writes during review.
- Delegate independent review using `.codex/agents/reviewer.toml`. Supply the check evidence, fingerprint, new files and previous findings. Compare the candidate tree with both the original base and the previous implementation checkpoint, including intervening spec commits. Use the original base for the first round.
- On CHANGES_REQUESTED, repeat verification and review after fixes. On BLOCKED, resolve or report the blocker. Only independent PASS on the unchanged result completes review.

After PASS save the fingerprint and report **Awaiting functional review**. Include branch, checkout, original base, prior checkpoints, test results, review rounds, risks, browser walkthrough and the exact resume and accept commands. Leave all current changes visible in Local Changes.
