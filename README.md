# PMCC Desk

PMCC Desk is a local workbench for Poor Man’s Covered Call campaigns. Set up brokerage accounts and open their campaign dashboards. See the [interactive HTML prototype](prototype/index.html) for the proposed workflow and [AGENTS.md](AGENTS.md) for specification links.

## Run locally

Use Node.js 26.15.1 or a newer Node 26 release. With nvm, run `nvm install` from the repository root to install and select the latest Node 26 release. The project checks the Node version during installation.

```sh
nvm install
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The server listens on loopback. `npm run dev` applies pending local SQLite migrations before starting, using the same environment settings as Next.js. SQLite defaults to `data/pmcc-desk.db`. To use another file, set `DB_URL` in the shell or copy `.env.example` to `.env.local` and change the value. Remote databases require an explicit `npm run db:migrate`. To create two synthetic accounts and three portfolios after migrating, run `npm run db:seed`.

## Set up brokerage accounts

Start with a migrated local database. Skip the optional demo seed to try account setup from an empty list. Home shows **Brokerage accounts** when there are zero or multiple accounts. With one account, home opens its dashboard directly.

Choose **Add account** below the empty message or next to the table heading. Select **Tastytrade**, **Schwab** or **Other**, then review the suggested **Account name** and the starting **Default** portfolio. You can change the name before selecting **Confirm account**. Confirm opens the new dashboard. Cancel closes the form without saving.

Follow **All accounts** on a dashboard to open the read-only account table, including when there is just one account. The table shows the account name, brokerage, portfolio name or count, and expected CSV format. Open a dashboard by selecting the account name.

The dashboard’s **Portfolio** selector defaults to **All portfolios** for that account. Pick one of its portfolios to narrow Active Campaigns, Capital & Risk and Historical. The URL preserves the open account and portfolio when you refresh or share a link.

The expected format is Tastytrade transaction history CSV for Tastytrade accounts and Neutral CSV for Schwab, Other and existing unlabeled accounts. These labels are informational at this stage.

The local account API resolves ownership on the server. List and create accounts with these requests while the app is running.

```sh
curl http://localhost:3000/api/accounts
curl -X POST http://localhost:3000/api/accounts \
  -H 'Content-Type: application/json' \
  -d '{"brokerage":"Tastytrade"}'
curl -X POST http://localhost:3000/api/accounts \
  -H 'Content-Type: application/json' \
  -d '{"brokerage":"Tastytrade","accountName":"IRA"}'
```

Omit `accountName` to generate a distinct account name. Supplied names must contain 1 to 100 characters after trimming whitespace. Requests containing `nickname` return HTTP 400. POST returns the created account and its Default portfolio with HTTP 201. GET returns the account list, which is empty before setup. Successful responses use an `{ok, data}` envelope and expose the account name as `accountName` along with account and portfolio UUIDs.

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

Use `$task new <number>` with the agreed title to open a specification, then `$task start <number>` after the specification is approved and committed. The [task history guide](specs/design/task-history-usage.md) covers specification milestones, local Codex hook trust, and history, usage and export commands. The private history remains available from `main` after the task worktree is closed.

For feedback or specification amendments, use plain `resume`. If you edited code, tests or configuration directly, leave the edits unstaged and use `resume --include-owner-edits`. The same path works for Task 1.0 without automatic commits. Acceptance requires an exact match to the latest reviewed files.

Add `dry run only` for a read-only preflight. Publishing, merging and removing the worktree require separate authorization.

### Close a merged task

From the Codex session on `main`, use `$task 1.0 close` to remove the task worktree and its local branch. Use `$task 1.0 close dry run only` to preview the result. Remote branches are unaffected.

From a shell, run `sh .agents/skills/task/scripts/close-task.sh 1.0` for the preview, or add `--apply` to close the task.

The script requires the exact task tip to be in `main`'s history. It can discard the task's ignored SQLite database and sidecars under `data/`, local PyCharm files and generated build or test artifacts. It removes other untracked files only when their content and executable status match committed `main` at the same path. Tracked edits and all other local files block cleanup. Use the preview to identify data you want to keep.

## Verify

```sh
npm run check
npm run build
npx playwright install chromium
npm run test:e2e
```

The database checks use temporary files and cover repeat migrations, owner isolation and account creation rollback. Browser checks start a local server on port 3100 with a separate migrated scratch database. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing compatible Chromium binary. If this checkout already has a development server running, use `PMCC_E2E_USE_BUILD=1 npm run review:check` to run browser checks against the production build on port 3100.

Run `npm run db:generate` after changing the Drizzle schema and review the resulting migration. This command fetches the pinned Drizzle Kit generator on demand. The generator may report two upstream loader deprecations on its first download. Applying existing migrations uses the regular project install.

`tests/fixtures/` contains the synthetic neutral CSVs from the technical design. The opening balance and transactions represent alternative starts for the same position. The scaffold has no CSV importer yet. Native Tastytrade support still needs verification against representative exports. Store personal samples under the ignored `fixtures/private/` directory.
