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

## Implementation and verification

- Follow the planned Next.js, TypeScript, Tailwind and Drizzle stack. Use local SQLite by default and preserve the hosted Turso path. Keep accounting, matching and policy calculations independent of React, SQL and external services.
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
