# PMCC Desk — Progressive implementation plan

**Version 1.3 · December 30, 2026**
[Product specification v1.4](PMCC%20Desk%20Complete%20Specification.md) · [Technical design v1.3](PMCC%20Desk%20Technical%20Design%20Document.md)

**Start with Stage 0.** The first milestone is a reconciled campaign reconstructed from CSV without any provider connection. The first usable standalone workbench arrives in Stage 3. The first hosted release ends after Stage 8. Each stage produces a runnable increment. Stage commands below are scripts to implement in the new repository. They do not exist yet.

## 1. Delivery rules

- Use local file-backed SQLite by default and Drizzle migrations across local and hosted libSQL. Hosted deployments require authenticated single-owner access and explicit hosted configuration. Local use requires neither.
- CSV is the only financial input. Prove initial import and recurring updates without typing, editing a spreadsheet, logging into a broker or connecting to live market services. Include raw Tastytrade transaction CSV and the neutral CSV path. Use synthetic fixtures for CI and real, private exports for format verification.
- Add tests alongside each feature. Keep the product §7 test numbers stable and extend earlier tests as additional views become available. Every stage must pass `npm run check` (lint, types, unit and integration tests available so far). Run `npm run test:e2e` with the applicable Playwright cases from the first UI slice.
- Keep broker exports, tokens, databases, logs containing positions and backup artifacts private. Never use personal CSVs in CI. Use sanitized equivalents for reproducible failures. Preview real exports locally in an isolated scratch database with broker writes disabled.
- Record actual validation evidence, skipped checks and integration prerequisites per stage. A fixture test does not establish a broker entitlement or a working restore.

## 2. Stages and exit checks

### Stage 0 — Bootstrap and verify input contracts

Create the Next.js/TypeScript/Tailwind app, Drizzle client, migrations, environment example and test runners. Ignore `fixtures/private/`, `data/`, WAL sidecars, credentials and backups before adding private files. Provide optional synthetic seeds with two accounts, multiple portfolios, active and archived records. Implement `npm run db:migrate`, `npm run dev` and `npm run check`. Verify repeated migration on an empty scratch database and a successful local page load.

Start with the synthetic transaction, position and market CSVs in design §§6.1–6.2. Add fixtures for split fills, rolls, partial coverage, stock events and separate accounts. Obtain redacted, unmodified-format Tastytrade exports including overlapping history. Validate headers, timestamps, fee signs, identifiers and representative event types. Record the supported variants. Missing samples block claims of native compatibility only. Continue building the neutral import path independently.

### Stage 1 — Pure ledger math, CSV and deterministic quotes

Implement header detection, versioned Tastytrade and neutral CSV readers, saved mappings, ordered event mapping, identity candidates, group splitting, allocation, P&L, basis, returns, target calculations, screen ranking and trigger transition functions. Implement market snapshot CSV validation, historical closes and a simulated clock. Provide `npm run csv:preview -- tests/fixtures/trades.csv` with redacted summaries and reason codes.

**Verify tests 6, 8, 13, 14, 18 and 21 at the domain layer.** Encode product §6.5, a partial short close with fees, negative realized credits, expiry, zero denominators, price gaps, stale data, 13/14 calendar days across DST and XIRR failure modes. Test 65% as 0.65 and verify rounding respects tick direction.

### Stage 2 — Account-scoped persistence, import and reconciliation

Migrate accounts, portfolios, linked campaigns, lots, groups, events, allocations, stock, opening balances, audit and review history. Implement file-only staging, audited commit and reconciliation for transactions, opening positions, observations and replacement files. Provide generated account and portfolio defaults. Reject direct financial writes and field overrides. Use real transactions. Verify same-account cross-portfolio deduplication and separate accounts with overlapping order IDs. Add a private local import and reconciliation script.

**Verify tests 9–16 through the API and database.** Include indistinguishable collisions, reverse file order, same-batch dependencies, concurrent commits, a stale preview, mid-batch rollback, adjusted contracts and cross-format reconciliation. Verify linked assignment/exercise and stock records from exported CSV rows. A reimport must preserve balances, row counts and journal links.

**First milestone.** Import one campaign from opening through a short roll and partial exit. Compare quantities, fees, cash, basis and targets with expected results. Replay overlapping exports, then import the final exit and reconcile archived P&L. Verify no quote file is required for basis, cash or targets. Compare native and equivalent neutral inputs in separate clean databases.

### Stage 3 — Active workbench and user decisions

Implement one CSV drawer for drag-and-drop, source detection, account defaults, exception-only review, immutable previews and confirmation. Add the scope switcher, portfolio creation and reassignment, grouped queue, group inspector and closed-short history. Add short GTC and diagonal target displays, coverage, wait/reassess, settings, contingency notes, structured triggers and journal. Include mobile and empty states.

**Verify tests 1–6, 9–17 and 19 through the available UI.** Check action counts, focus, partial coverage, independent harvesting and waiting, early recovery, persisted changes across reloads and failed-save recovery. Import snapshot CSVs for marks, bid/ask, Greeks and candidate calls. Show target calculations even without quotes. Exercise local alert instructions and the first half of tests 25 and 27 from an empty database. Carry full cross-view scope and exit focus tests into Stages 4–5.

### Stage 4 — Capital and risk

Implement active-only summaries, concentration, linked stock exposure, weighted basis, coverage, extrinsic paid, net theta and component breakdown. Show incomplete counts for missing inputs. Include scoped drill-down.

**Extend tests 2, 7 and 21.** Check positive capital shares total 100% before display rounding, uncovered theta remains negative for a negative-theta long, and remaining stock stays visible after a long exit. Exclude archived amounts.

### Stage 5 — History, strategy timeline and exports

Implement ticker groups, sector filtering, leg breakdown, XIRR/CAGR views, linked generation performance and historical settings. Finish focus behavior for closing imports. Add scoped CSV and native Excel (.xlsx) downloads to all three views using the same query layer.

**Complete tests 2, 8, 14, 16 and 22.** Reconcile one closed multi-leg campaign, a linked active successor and an incomplete baseline. Parse both downloads with independent readers. Confirm masked account labels, filters, units, totals, missing values, Unicode and formula-safe text. Confirm no credentials, private notes or out-of-scope records.

### Stage 6 — Standalone screening, reviews and portability

Finish on-demand screening of candidates from imported option-chain CSVs, moving averages from supplied closes, provenance, stale states, local trigger evaluation, review-date catch-up and copyable alert conditions. Test the owner-reported checklist without sending an external request. Alert and order entry stay in the user's trading platform.

**Complete tests 6, 17–21 and 25–26.** Start empty without provider tokens or external network access. Import transactions, balances in a separate migration case, and market snapshots. Screen candidates, review both targets, import roll and exit rows, reload and export. Repeat in a second account and verify isolated identities. Reopen after a gap to test overdue reminders. Verify neutral CSVs work without native readers.

### Stage 7 — Validate the CSV-only workflow

**Complete test 27 and repeat tests 9–16 and 25–26.** Run an initial import and a subsequent overlapping update with untouched supported Tastytrade exports, then compare positions, fees and cash against statements. Verify a click-only workflow including first-run defaults, format recognition, reusable mappings, group choices and correction via replacement CSV. Require no file edits or typed values. Exercise a missing quote field, rejected financial payloads, supersession and cross-format replay. Check how many rows need review, why and how long the process takes.

Release native support only after verifying representative source files. Preserve the separate neutral path and add Schwab-specific recognition when verified exports are available. Track time spent exporting and reconciling to guide later automation decisions.

### Stage 8 — Hosted release and recovery

Deploy the authenticated single-owner web service with hosted Turso. Select authentication and private backup storage. Run scheduled backups separately from market functions. Keep standalone SQLite and local restore tooling. Verify migrations on an isolated hosted instance. Ensure the hosted app also works without brokerage configuration.

**Complete tests 23–24 and rerun tests 1–27.** Include access and scope rejection, responsive navigation, private backup failure notification, isolated restore and the standalone regression. Require `npm run check`, `npm run test:e2e`, `npm run build` and `npm run test:restore`. Record the last successful snapshot, restore duration and balance reconciliation. Keep personal data and production secrets outside CI.

## 3. Decisions to validate during implementation

| When | Proposed starting point | Evidence or decision needed |
| --- | --- | --- |
| Before schema freeze | Local account IDs, neutral events, explicit group allocations, exchange calendar and exact net cash | Hand-worked fixtures including same-order executions, settlement and exercise. |
| Before the standalone trial | Gross short premium for the 50% GTC, conservative paired exit estimate, 65% harvest and 14-day review | Check manual ticket conventions, increments, spread warnings, recovery levels and observation freshness. |
| Before hosting | Single-owner access, in-app reminders and nightly encrypted backups with 30 daily snapshots | Choose hosting, sign-in, storage and retention. |
| Before any automation | Measure improvements against the CSV workflow | Establish owner value, required permissions, coverage, maintenance and cost for each candidate independently. |

## 4. Later options, subject to the trial

1. Add additional file readers or independent read-only market data where these save meaningful work. Keep CSV as the baseline and require a separate decision to enable non-file sources.
2. Evaluate broker transaction reconciliation, continuous monitoring, or individually approved native alerts separately. Verify each broker's support with representative data before committing. No automatic alert synchronization by default.
3. Consider order management only as a separate decision. Resolve overlapping short-only and diagonal GTC orders, partial fills and uncertain submission outcomes before designing any write path.
4. For future AI suggestions, reuse scoped queries and the existing audit trail. Add `agent_runs` and `agent_proposals` with actor, model, source snapshot, rationale, evidence, freshness, priority and status. Deduplicate by campaign, proposal type and signal snapshot. Accept, dismiss or snooze proposals explicitly. Only approved changes enter the application use cases. Agents cannot hide risk signals, rewrite fills or place orders.
