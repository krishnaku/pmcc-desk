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

### After your first review

Test the walkthrough in the task worktree. Tell Codex what needs to change or edit the task file **in that worktree**. For example, add a numbered round under `## Functional review` with each action and its expected result. Keep larger new features for separate tasks.

From the main project chat, run the following command to apply the feedback.

```text
$task 1.0 resume
```

The coordinator reuses the task branch and its local edits, then repeats testing and independent review. Add `dry run only` to check which file and worktree it will use. After code review passes, the task stays open for your acceptance.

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
