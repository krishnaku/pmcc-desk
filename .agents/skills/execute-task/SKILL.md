---
name: execute-task
description: Run one approved PMCC Desk implementation task by number through the implementer, automated checks and independent review. Use for task execution, not planning, skill setup or questions about the pipeline.
---

# Execute one PMCC Desk task

Treat a direct request such as `$execute-task 1.0` as authorization to begin that task locally. The primary agent coordinates. Assigned implementers and reviewers follow only their assigned role.

## Resolve the task

1. From the PMCC Desk repository root, read `AGENTS.md`, especially **Task pipeline**. Treat the number as text, preserving every digit. In `specs/tasks/`, require exactly one `Task-<number>-<slug>.md` file. Match the literal number including the trailing hyphen delimiter. For example, `1.0` selects `Task-1.0-setup-brokerage.md` and cannot match `1.01`. Never choose a nearby number or start the next task.
2. If the request lacks a unique task, list available task numbers and titles and ask which to run before changing anything. A request to explain or dry-run the skill ends after a read-only preflight.
3. Read the entire task including collapsed sections. Check prerequisites, branch, worktrees and local changes. Announce the selected goal and how the owner will verify it. Do not require another confirmation for a clear execution request.

## Select agents before creating a branch

Read the approved task’s opening YAML frontmatter. Resolve `implementer` and `reviewer` independently using the role defaults in the repository’s `AGENTS.md` when a role is omitted. Each supplied role must have both `model` and `reasoning_effort`. Leave the coordinator unchanged.

- Check both pairs against the session’s available agent models and supported efforts. Report the resolved pairs, including in dry runs. If a selection is malformed, unavailable or cannot be honored, report BLOCKED with the role and reason. Do not silently substitute models.
- On every spawn pass the resolved `model` and `reasoning_effort` as actual spawn parameters. For tools with `fork_turns`, use `fork_turns="none"` to allow overrides. Send the agent its role instructions, absolute working directory, task and AGENTS.md paths, base revision, assigned branch and handoff evidence explicitly because it has no prior conversation.
- Use the same pair for each role through fixes and re-review. When resuming, reuse an agent only if its settings match. Otherwise spawn a new agent with the prior findings and check results. Include both pairs in the completion report.

## Required main and task branch checks

1. Before creating or resuming any task, run `sh .agents/skills/execute-task/scripts/check-main.sh`. This includes dry runs. Require a checked-out local `main` at a valid commit with no staged, unstaged or nonignored untracked changes. On failure report BLOCKED and the reason. Do not create a branch or worktree, start implementation, stash, reset, commit or copy pending inputs to bypass the check.
2. Keep `main` checked out. For a new task record the returned commit and use `git worktree add -b <assigned-branch> <new-path> <commit>` with a dedicated branch named `task/<number>-<slug>`, for example `task/1.0-brokerage-accounts`. For a resumed task verify the existing checkout and original base. A dry run only reports the preflight and proposed checkout.
3. From the task checkout run `sh .agents/skills/execute-task/scripts/check-branch.sh <number> <assigned-branch>` before delegating. It rechecks main and validates the task branch. Pass both agents the verified branch name and absolute checkout path. Repeat before each implementation, correction and review pass. On failure pause work and preserve both checkouts.

## Coordinate the work

Follow the project pipeline in `AGENTS.md`. Use the committed task and pipeline files. Never copy credentials, private exports or databases.

- Delegate to the implementer using `.codex/agents/implementer.toml`. Give the agent the absolute checkout and task paths, baseline, scope and required checks.
- Require a clean `npm run review:check` and the task-specific checks on the current changes before requesting review. Return failures to the implementer.
- Freeze edits during review. Delegate to a separate reviewer using `.codex/agents/reviewer.toml`. Supply the full task diff, new files, check evidence and previous findings.
- On CHANGES_REQUESTED, return findings to the implementer and repeat verification and review. On BLOCKED, resolve the cause or report the concrete blocker. Only an independent PASS on the unchanged result completes review.

Hand back the branch and checkout, outcome, review rounds, verification results, remaining risks and browser walkthrough. Leave the work available for owner acceptance. Do not commit, publish, open a PR or merge without separate authorization.
