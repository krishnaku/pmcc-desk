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
