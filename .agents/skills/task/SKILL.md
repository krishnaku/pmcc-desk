---
name: task
description: Start or resume one approved PMCC Desk task by number after functional feedback or interruption through the implementer, automated checks and independent review. Use for task execution, not planning, skill setup or questions about the pipeline.
---

# Execute one PMCC Desk task

The primary agent coordinates. Assigned agents perform only their role.

| Command | Action |
| --- | --- |
| `$task 1.0` | Start the approved task locally. If already active, reuse its checkout using the resume procedure. |
| `$task 1.0 resume` | Continue existing work, including owner feedback. Never create a replacement branch or worktree. |
| Either command with `dry run only` | Report checkout, spec, pending amendments, model settings and blockers. No edits, delegation or execution. |

## Resolve the task

1. Read the coordinator’s repository `AGENTS.md`. Use task numbers literally, including every digit. If unclear, list available tasks and ask which to run. Questions and requests to record feedback alone never start implementation.
2. Check clean main as described below. For a new task resolve exactly one `specs/tasks/Task-<number>-<slug>.md` on main. Check for an existing task branch first. If a branch exists without an accessible checkout, report BLOCKED.
3. For resume, run `sh .agents/skills/task/scripts/resolve-resume.sh <number>` from the coordinator checkout. Use the returned worktree and spec paths, including local edits. Stop on missing or ambiguous results. Verify the actual branch, original base from the prior handoff or branch creation reflog, and prior work. Never substitute today’s main tip for the original base.
4. Read the full selected spec including collapsed sections. Check prerequisites and local changes. Announce the goal and verification steps. A direct start or resume command authorizes local execution.

## Functional review

- Keep the task open after code review. For owner feedback, follow **Functional review** in the coordinator’s `AGENTS.md`. Edit the task worktree only. Preserve earlier rounds, all implementation changes and unrelated edits.
- On resume, read the current requirements, review entries and acceptance checks from the worktree. Include owner changes made directly to the spec, even without a review heading. Reconcile them with prior findings and the original scope. Ask only about genuine conflicts. Record new feedback supplied with a resume request before delegating.
- Send the current spec path, amendments, previous findings and regression expectations to both agents. Use the coordinator’s current role instructions explicitly if the worktree predates this workflow. A prior PASS cannot cover a changed spec or implementation.
- If already awaiting acceptance with no new requirements, outstanding findings or changed files since the reviewed snapshot, return the walkthrough. Never invent changes. If evidence is missing, reverify before claiming PASS.

## Select agents before creating a branch

Read the approved task’s opening YAML frontmatter. Resolve `implementer` and `reviewer` independently using the role defaults in the repository’s `AGENTS.md` when a role is omitted. Each supplied role must have both `model` and `reasoning_effort`. Leave the coordinator unchanged.

- Check both pairs against the session’s available agent models and supported efforts. Report the resolved pairs, including in dry runs. If a selection is malformed, unavailable or cannot be honored, report BLOCKED with the role and reason. Do not silently substitute models.
- On every spawn pass the resolved `model` and `reasoning_effort` as actual spawn parameters. For tools with `fork_turns`, use `fork_turns="none"` to allow overrides. Send the agent its role instructions, absolute working directory, task and AGENTS.md paths, base revision, assigned branch and handoff evidence explicitly because it has no prior conversation.
- Use the same pair for each role through fixes and re-review. When resuming, reuse an agent only if its settings match. Otherwise spawn a new agent with the prior findings and check results. Include both pairs in the completion report.

## Required main and task branch checks

1. Before creating or resuming any task, run `sh .agents/skills/task/scripts/check-main.sh`. This includes dry runs. Require a checked-out local `main` at a valid commit with no staged, unstaged or nonignored untracked changes. On failure report BLOCKED and the reason. Do not create a branch or worktree, start implementation, stash, reset, commit or copy pending inputs to bypass the check.
2. Keep `main` checked out. For a new task record the returned commit and use `git worktree add -b <assigned-branch> <new-path> <commit>` with a dedicated branch named `task/<number>-<slug>`, for example `task/1.0-brokerage-accounts`. For a resumed task verify the existing checkout and original base. A dry run only reports the preflight and proposed checkout.
3. From the task checkout run `sh .agents/skills/task/scripts/check-branch.sh <number> <assigned-branch>` before delegating. It rechecks main and validates the task branch. Pass both agents the verified branch name and absolute checkout path. Repeat before each implementation, correction and review pass. On failure pause work and preserve both checkouts.

## Coordinate the work

Follow the project pipeline in `AGENTS.md`. Use the selected task file and current coordinator instructions. Never copy credentials, private exports or databases.

- Delegate to the implementer using `.codex/agents/implementer.toml`. Give the agent the absolute checkout and task paths, baseline, scope and required checks.
- Require a clean `npm run review:check` and the task-specific checks on the current changes before requesting review. Return failures to the implementer.
- Freeze edits during review. Delegate to a separate reviewer using `.codex/agents/reviewer.toml`. Supply the full task diff, new files, check evidence and previous findings.
- On CHANGES_REQUESTED, return findings to the implementer and repeat verification and review. On BLOCKED, resolve the cause or report the concrete blocker. Only an independent PASS on the unchanged result completes review.

After PASS report **Awaiting functional review**. Include branch, checkout, original base, task file, review rounds, checks, changes since last review, risks and a browser walkthrough for the amended behavior. Keep the worktree available and show the exact resume command. Only explicit owner acceptance closes functional review. Do not commit, publish, open a PR or merge without separate authorization.
