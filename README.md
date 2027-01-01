# PMCC Desk

PMCC Desk is a local workbench for Poor Man’s Covered Call campaigns. The Stage 0 scaffold includes a Next.js app shell, Tailwind, Drizzle migrations for brokerage accounts and portfolios, and local checks. See the [interactive HTML prototype](prototype/index.html) for the proposed workflow and [AGENTS.md](AGENTS.md) for specification links.

## Run locally

Use Node.js 26.15.1 or a newer Node 26 release. With nvm, run `nvm install` from the repository root to install and select the latest Node 26 release. The project checks the Node version during installation.

```sh
nvm install
npm ci
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). The server listens on loopback. SQLite defaults to `data/pmcc-desk.db`. To use another file, set `DB_URL` in the shell or copy `.env.example` to `.env.local` and change the value. To create two synthetic accounts and three portfolios after migrating, run `npm run db:seed`.

## Run an implementation task

In a Codex chat for this project, enter the [task skill](.agents/skills/task/SKILL.md) and the task number.

```text
$task 1.0
```

This starts [Task 1.0](specs/tasks/Task-1.0-setup-brokerage.md). Replace `1.0` with the exact task number for another task. Add `dry run only` to preview the selection without starting work.
The [coordinator instructions](AGENTS.md#task-pipeline) route work to a writer, then an independent reviewer. The reviewer assesses design, behavior and test coverage. Required changes repeat the checks and review.

**Start with a clean local `main`.** Run `sh .agents/skills/task/scripts/check-main.sh` to verify it. The command prints the base commit on success. Pending staged, unstaged or nonignored untracked changes block the pipeline before branch creation.

Each task requires its own short-lived branch, for example `task/1.0-brokerage-accounts`. The pipeline checks the assigned branch before implementation, fixes and review. Keep `main` checked out. Use one worktree per task and a separate scratch database. The implementer and reviewer inspect the same checkout in sequence. Start dependent tasks after the prerequisite merges.

Run `npm run review:check` before review. It runs zero-warning ESLint, type checks, Vitest, a production build and Playwright. The strict build rejects nonzero exits and common diagnostic markers in both output streams. Inspect the log for unfamiliar warnings too.

GitHub Actions runs the same command on pull requests and pushes to main. To enforce it, require a pull request and the **Build and test** check on main after the workflow has run. The agent verdict is local. Review the browser walkthrough and the final diff before squash-merging and deleting the task branch.

### Functional review and local checkpoints

After code review passes, inspect the unstaged changes in PyCharm’s **Local Changes** and try the browser walkthrough. The coordinator records a fingerprint of the reviewed files. Local checkpoint commits apply from Task 1.1 onward.

| Your decision | Command in the main project chat | Result |
| --- | --- | --- |
| Request changes | `$task 1.1 resume` | Save the reviewed implementation and approved spec amendments as separate local commits. Start the next round with a clean worktree. |
| Submit your own worktree edits for review | `$task 1.1 resume --include-owner-edits` | Run fresh checks and independent review on the in-scope edits. Return for functional review with edits unstaged. |
| Accept the result | `$task 1.1 accept` | Save the exact reviewed implementation on the task branch and report the accepted commit. |

For feedback or specification amendments, use plain `resume`. If you edited code, tests or configuration directly, leave the edits unstaged and use `resume --include-owner-edits`. The same path works for Task 1.0 without automatic commits. Acceptance requires an exact match to the latest reviewed files.

Add `dry run only` for a read-only preflight. Publishing, merging and removing the worktree require separate authorization.

## Verify

```sh
npm run check
npm run build
npx playwright install chromium
npm run test:e2e
```

The database check uses a temporary file and tests a second migration run and account isolation constraints. The browser smoke test starts a local server on port 3100. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing compatible Chromium binary.

Run `npm run db:generate` after changing the Drizzle schema and review the resulting migration. This command fetches the pinned Drizzle Kit generator on demand. The generator may report two upstream loader deprecations on its first download. Applying existing migrations uses the regular project install.

`tests/fixtures/` contains the synthetic neutral CSVs from the technical design. The opening balance and transactions represent alternative starts for the same position. The scaffold has no CSV importer yet. Native Tastytrade support still needs verification against representative exports. Store personal samples under the ignored `fixtures/private/` directory.
