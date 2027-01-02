# PMCC Desk

PMCC Desk is a personal workbench for managing Poor Man’s Covered Call campaigns across brokerage accounts and portfolios. The repository contains the Stage 0 app shell, database tooling, specs and a standalone HTML prototype. See [README.md](README.md) for local setup and verification.

## Project references

- [Product specification](specs/PMCC%20Desk%20Complete%20Specification.md) defines behavior, accounting formulas and acceptance tests.
- [Technical design](specs/PMCC%20Desk%20Technical%20Design%20Document.md) defines architecture, storage and CSV contracts.
- [Implementation plan](specs/PMCC%20Desk%20Progressive%20Implementation%20Plan.md) defines the delivery sequence and verification gates.
- [HTML prototype](prototype/index.html) illustrates the proposed UI with synthetic data. Open it directly in a browser. Its simulated commits and calculations are for UI review. Use the product specification for production behavior.

The implementation readiness review records earlier findings. Use the current specifications and the owner's latest decisions when revisiting those findings.

## Release scope

- CSV is the sole financial data input for the first release. This includes starting positions, transactions, corrections and market observations. A supported export should work as supplied. Use read-only staging and let the user choose accounts, portfolios and matches without rekeying financial values. Keep notes and settings editable.
- Support native Tastytrade transaction CSV and broker-neutral CSV. Keep broker-specific parsing in adapters. Validate native formats with representative exports before claiming compatibility. Schwab can use the neutral path while its native format awaits verification.
- Keep the full workflow usable locally without broker credentials or a market-data connection. Missing or stale observations should affect only the metrics and signals that depend on them. Show the observation time and data source.
- Calculate GTC prices and provide copyable alert instructions. The user places orders and configures alerts in their broker platform. Live feeds, brokerage APIs and automated order or alert management are deferred.

## Record specification milestones

When starting a task specification, register it in the local [task history](specs/design/task-history-usage.md). Reuse the ID for later spec activity, attach the formal number when assigned and record readiness after approval. Record concise decisions and their evidence. Use the task skill for lifecycle and handoff recording after readiness. Skip recording during dry runs.

## Task pipeline

When the owner requests implementation of a ready task in `specs/tasks/`, the primary agent coordinates this sequence. Planning and documentation requests do not start implementation. Assigned subagents perform only their role and never start another pipeline.

**Resume and accept.** Follow the [task skill](.agents/skills/task/SKILL.md#resolve-the-task) for `$task <number> resume`, `$task <number> resume --include-owner-edits` and `$task <number> accept`. Resolve the existing task worktree before reading the amended specification or selecting models. The task worktree may contain pending changes. Preserve them and keep the original branch, base and task number.

**Local checkpoints start with Task 1.1.** Follow the [checkpoint procedure](.agents/skills/task/SKILL.md#local-checkpoints) for direct requests and skill invocations. Task 1.0 remains on the previous workflow with no automatic commits. Dry runs never write.

- After passing checks and independent review, save the reviewed HEAD, Git tree fingerprint and PASS evidence outside the working files as specified in the skill. Leave all implementation and feedback changes unstaged and uncommitted for the owner to inspect.
- Only the coordinator may checkpoint on the assigned task branch, and only on explicit `resume` or `accept`. Verify the saved fingerprint before each commit. If code changed, block the checkpoint and require fresh checks and independent review. Preserve unexpected work.
- On plain `resume`, allow only explicitly approved specification amendments beyond the reviewed tree. Commit the reviewed implementation first, then the amendments separately. Verify a clean task worktree before new implementation. Use the original task base and the last implementation checkpoint for independent review. In-round fixes reuse the round baseline.
- On `resume --include-owner-edits`, follow the [owner edits procedure](.agents/skills/task/SKILL.md#review-owner-edits). Use the existing worktree as the next candidate and defer checkpointing until it passes fresh checks and independent review. This path also applies to Task 1.0 without automatic commits.
- On `accept`, require an exact fingerprint match with no pending amendments. Commit the verified result locally and report the accepted SHA. Verify each commit’s parent and tree. Never automatically commit to main, push, open a PR, merge or remove a worktree.

**Model selection.** Follow the [task model selection rules](.agents/skills/task/SKILL.md#select-agents-before-creating-a-branch) for every task, including direct requests. Pass the task’s model and reasoning effort explicitly to each agent. Keep role TOMLs free of model overrides. For omitted roles use these project defaults.

| Role | Model | Reasoning effort |
| --- | --- | --- |
| Implementer | `gpt-6.2-sol` | `high` |
| Reviewer | `gpt-6.3-astra` | `high` |

**Require a clean local main before starting, resuming or accepting any task.** Run `sh .agents/skills/task/scripts/check-main.sh` before creating any branch or worktree. Staged, unstaged or nonignored untracked changes block work. Report the blocker and preserve all files. Never auto-commit, stash or discard changes to pass this check.

**Each task must have its own branch** named `task/<number>-<slug>`. The coordinator and both agents must run `sh .agents/skills/task/scripts/check-branch.sh <number> <assigned-branch>` in the assigned checkout before each handoff or pass. This also checks main. Any failure blocks implementation and review.

1. Read the approved task. Record the base revision and create the task branch from current `main`, or resume the same task’s existing branch. Keep main checked out and use a dedicated worktree for each task. Preserve the owner’s work. Ensure the task and role files are available in the checkout.
2. Spawn a separate [implementer](.codex/agents/implementer.toml) as sole implementation writer. Give it the task path, base revision, checkout and regression requirements. Wait for the implementation and tests.
3. Require passing `npm run review:check` evidence for the exact changes under review. No skipped required checks. On failure return diagnostics to the implementer before review. Never silence warnings or relax the gate to pass.
4. Pause writes. Spawn a separate [reviewer](.codex/agents/reviewer.toml) with the task, base, full change including untracked files and check results. Use the named roles when supported. Otherwise give each separate agent its linked instructions explicitly. If independent review is unavailable, report it as blocked.
5. Relay required findings to the same implementer. After every change repeat checks and independent review of the full updated diff. Continue until PASS without a fixed round limit. Resolve disagreements with evidence. Escalate genuine blockers or repeated deadlock to the owner. Optional suggestions do not expand scope.
6. A PASS covers only the reviewed fingerprint. Save the evidence without staging or committing. Report checks, review rounds, residual risks and the browser walkthrough. Leave publishing and merging to the owner unless explicitly authorized.

### Functional review

After independent PASS and fingerprint verification, report **Awaiting functional review**. Report the original base commit, task branch and path, test results, remaining risks, browser steps and the resume and accept commands. Keep the worktree and database available for testing.

- Record actionable owner feedback in the active worktree’s task file under `## Functional review`. Append a numbered `### Review 1`, `### Review 2`, etc. Preserve earlier rounds. Give each item an observable expected result and a way to verify it.
- For bugs, retain the existing requirement and add a regression case. For clarifications or small changes, update the relevant requirement, walkthrough, acceptance checks and affected design documents in that worktree. Keep independent new features separate for future tasks.
- A request to amend the spec alone leaves the documentation changes pending in the worktree. On resume, supply both agents with the revised scope. Repeat all checks and full independent review against the original base, including staged, unstaged and new files. Report each item’s result and evidence. Keep code verification distinct from owner acceptance.
- The owner can submit direct worktree edits with `resume --include-owner-edits`. Record the purpose and verification steps in the next functional review entry. Update the spec and acceptance criteria when behavior changes. Review the delta from the last PASS as well as the full task change.
- Only the owner can accept the functionality. Only the explicit accept command authorizes the final local checkpoint. Publishing, merging and worktree removal require separate authorization.

## Implementation and verification

- Scope each implementation task to the smallest usable outcome the owner can independently review and test. Include the changes needed across storage, business logic, API and UI to exercise that outcome end to end. Split larger tasks by user action. Keep unrelated changes for later increments.
- Name each task file `specs/tasks/Task-<number>-<slug>.md`. Use a unique task number and a short, lowercase, hyphenated action phrase.
- Choose models during planning. Start each task spec with YAML frontmatter like [Task 1.0](specs/tasks/Task-1.0-setup-brokerage.md). Record `model` and `reasoning_effort` for both `implementer` and `reviewer`. Consider Astra for complex accounting, matching or migration work.
- Write task specs in plain language. Lead with the goal, starting point, browser actions and expected results. Follow the walkthrough with the scope instruction “This file defines the entire scope of the task. Implement only what it specifies.” Put implementation details and test cases below the walkthrough. Use expandable sections for lengthy reference material.
- Record functional feedback from chat in the active task worktree. For UI changes, specify empty, single-item and populated states where relevant. Name visible controls, placement, read-only fields and what changes on success or cancel. Include a compact example when layout matters.
- Give each task a short manual walkthrough with expected results and regression checks for existing workflows. Preserve existing behavior and data unless the owner explicitly changes a requirement.

- Follow the planned Next.js, TypeScript, Tailwind and Drizzle stack. Use local SQLite by default and preserve the hosted Turso path. Keep accounting, matching and policy calculations independent of React, SQL and external services.
- Use `@/` for imports that would otherwise traverse a parent directory to reach a module under `src/`. Keep `./` imports for sibling modules. Apply this convention to imports you add or modify.
- Use integer primary and foreign keys for internal entity rows. Store app-generated stable external references as separate UUIDs. Keep exceptions for readable synthetic text keys clear in context.
- Scope execution identity to the brokerage account across portfolios. Preserve distinct fills within a single order. Stage ambiguities for review, retain source provenance and commit atomically. Reimporting overlapping files must leave previously imported fills and balances intact.
- Preserve purchase lots and group-level basis through partial closes. Apply realized short P&L to the associated group. Calculate minimum strike and harvest targets per group. Use the worked examples in the product spec to check the results.
- Verify each implementation stage against the plan and applicable acceptance tests. Once available, run `npm run check` and the relevant `npm run test:e2e` cases. Report checks that could not run or formats verified only with synthetic data.
- Keep real brokerage exports, local databases, backups and credentials out of version control and CI. Use synthetic fixtures for automated tests and private scratch databases for real export validation.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Typescript coding rules

- Use `@/` for imports that would otherwise traverse a parent directory into `src/`. Keep `./` imports for sibling modules. Apply this convention to imports you add or modify.
