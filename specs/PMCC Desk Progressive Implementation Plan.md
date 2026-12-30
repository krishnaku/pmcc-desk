# PMCC Desk — Progressive Implementation Plan

**Companion Specs:** `pmcc-desk-complete-spec.md` (v1.1), `pmcc-desk-tech-design.md` (v1.0)  
**Primary Goal:** Evolve PMCC Desk from a local repo in small, testable stages so you can validate math, test real Tastytrade CSV exports, and tweak workflows before ever depending on Turso or Vercel.  
**Audience:** Any developer or coding agent implementing from the repo.

---

## 1\. Local-First Portability Rules (Mandatory Across All Stages)

1. **Default Local DB:** Default to a local SQLite file (e.g., `./data/pmcc-desk.db` via `better-sqlite3` or `@libsql/client` with `file:./data/pmcc-desk.db`). Only switch to remote Turso when `DB_URL` / `TURSO_DATABASE_URL` is explicitly configured.  
2. **No Platform Coupling:** Do not import Vercel-specific SDKs, Edge-only APIs, or hosted cron assumptions into `src/domain/` or `src/application/`.  
3. **Provider Ports:** Quote/SMA fetching must sit behind a `QuoteProvider` interface with a local fixture/mock adapter first so CSV import and decision workflows work offline.  
4. **Clean Verification Gate at Every Stage:** Each stage ends with a concrete local run command, automated tests (unit/integration/E2E), and a real-CSV smoke check.  
5. **Co-Evolving Acceptance Tests:** Every stage adds or tightens tests against `pmcc-desk-complete-spec.md` (Tests 1–12) as soon as the corresponding seam exists—never deferring all E2E validation to the final stage.

---

## 2\. Stage-by-Stage Implementation Sequence (With Co-Evolving Acceptance Tests)

### Stage 0 — Repo Bootstrap & Local Persistence Seam

* **Objective:** Create a runnable Next.js \+ TypeScript \+ Tailwind repo with local SQLite migrations, concurrency hygiene, and a seeded `Core Sectors` portfolio.  
* **Deliverables:**  
  * Repo structure matching `pmcc-desk-tech-design.md`, plus `.env.example` (`DB_URL=file:./data/pmcc-desk.db`; optional `DATABASE_URL` / `TURSO_AUTH_TOKEN`).  
  * Drizzle schema (`portfolios`, `campaigns`, `legs`, `fills`, `journal_entries`, `quote_cache`) \+ local SQLite client (`./data/pmcc-desk.db`, gitignored) with **WAL mode** and a **busy timeout** enabled.  
  * Seed script for initial basket and sample archived/active fixtures (optional via `SEED_FIXTURES=1`).  
* **Acceptance & Verification Slice:**  
  * Smoke check: `npm run db:migrate` runs twice idempotently on a fresh temp DB; `npm run dev` serves HTTP 200 on `/`.  
  * Real-CSV check: confirm `fixtures/private/` is gitignored.

### Stage 1 — Pure Domain Math & CSV Parser (Unit-Test First)

* **Objective:** Lock down all deterministic calculations, UTC date normalization, broker quirks, and Tastytrade CSV parsing before wiring UI or HTTP routes.  
* **Deliverables:**  
  * `src/domain/csv/tastytradeParser.ts` & `dedupeHash.ts` (portfolio-scoped; include fill sequence/timestamp or normalized execution key so **partial fills / multi-fill orders** under one `Order #` are not collapsed; support `RECEIVE_DELIVER` / `EXPIRATION` rows).  
  * `src/domain/analytics/activeBasis.ts` (sequential post-close basis, min strike, extrinsic paid %, theta/day, MA flags, and **contract-count scaling** when `openQty` decreases on partial LEAP closes).  
  * `src/domain/analytics/annualizedReturn.ts` (leg linear ROC, `< 14d` short-hold flag using **UTC calendar-midnight day diffs** so DST never distorts hold length, campaign CAGR).  
  * `src/domain/analytics/xirrSolver.ts` (Newton-Raphson \+ bisection fallback).  
  * `src/domain/policies/harvestPolicy.ts` (optional reference helper).  
* **Acceptance & Verification Slice:**  
  * Unit tests covering CSV edge cases, split/partial fills, UTC DST day boundaries, portfolio-scoped dedupe hashes, sequential post-close basis, partial-close scaling, `< 14d` short-hold flags, and XIRR convergence/fallback.  
  * Real-CSV check: `npx tsx scripts/preview-csv.ts fixtures/private/sample.csv` prints normalized fills, redacts sensitive account fields, and surfaces warnings without errors.

### Stage 2 — Campaign Matcher & Transactional Import Use Case

* **Objective:** Turn parsed CSV rows into staged matches (`NEW_CAMPAIGN`, `ATTACH`, `PICK_CAMPAIGN`, `SKIP_DUP`), handle assignments/expirations/manual adjustments, and commit them atomically to local SQLite.  
* **Deliverables:**  
  * `src/application/importUseCase.ts` (`stageCsvImport`, `commitStagedImport`, plus an auditable **Manual Fill / Adjustment** entry path with `source = "MANUAL"`).  
  * Repository implementations for local SQLite (`PortfolioRepo`, `CampaignRepo`, `FillRepo`).  
  * `POST /api/imports/stage` and `POST /api/imports/commit`.  
* **Acceptance & Verification Slice:**  
  * Integration tests mapped to **Spec Tests 9, 10, and 11 (backend/DB contract)**: new ticker (`XLK`) creation, partial-fill preservation, expiration/assignment handling, duplicate re-upload idempotency (`0` new rows), and multi-campaign `PICK_CAMPAIGN` disambiguation \+ rollback on error.  
  * Real-CSV check: import a real 30–90 day Tastytrade CSV export into a scratch DB, re-import once, verify zero duplicates.

### Stage 3 — Active Campaigns Workbench (Core Daily Loop)

* **Objective:** Deliver View 1 end-to-end against local SQLite: Daily Decision Queue, Decision Inspector, MA strip, optional Harvest Reference (off by default, hidden when no short leg), Contingency Trigger persistence, and Decision Log entries.  
* **Deliverables:**  
  * `GET /api/campaigns`, `PATCH /api/campaigns/[id]/trigger`, `POST /api/campaigns/[id]/journal`, `PATCH /api/campaigns/[id]/harvest`.  
  * `ActiveWorkbenchView`, `DecisionQueue`, `DecisionInspector`, `CsvImportDrawer`.  
* **Acceptance & Verification Slice:**  
  * Playwright E2E slice for **Spec Tests 3, 4, 5, 6, 9, 10, and 11 (UI flow)** against local SQLite (reloaded across page refreshes).  
  * Real-CSV check: import real CSVs containing a new ticker and a roll; verify basis, min strike, triggers, and journal notes survive reloads.

### Stage 4 — Multi-Portfolio Baskets & Consolidated Grouping

* **Objective:** Support multiple baskets/accounts and enforce collapsible portfolio grouping when `All Portfolios` is active.  
* **Deliverables:**  
  * `GET /api/portfolios`, `POST /api/portfolios`, `AddPortfolioModal`.  
  * Portfolio-scoped `dedupeHash` and target basket selector in the CSV Import drawer.  
  * Collapsible portfolio headers in `DecisionQueue` for `ALL` scope.  
* **Acceptance & Verification Slice:**  
  * Playwright E2E slice \+ integration tests for **Spec Tests 1, 2, and 12**: collapsible `ALL` portfolio grouping, cross-view basket scoping, new basket creation, and cross-basket `orderNo` isolation.  
  * Real-CSV check: import two separate CSVs into two baskets and confirm roll-up vs. sleeve totals.

### Stage 5 — Capital Allocation & Risk View

* **Objective:** Deliver View 2 (active-only exposure, concentration bars, theta, average extrinsic paid) with row click-through to the Decision Inspector.  
* **Deliverables:**  
  * `CapitalRiskView` wired to scoped ViewModels.  
  * Portfolio column visibility gated on `portfolioScope === "ALL"`.  
* **Acceptance & Verification Slice:**  
  * Playwright E2E slice for **Spec Test 7** \+ math assertions: archived P\&L excluded, `Portfolio` column only in `ALL` scope, row click focuses campaign in Active Campaigns, shares sum to \~100%.  
  * Real-CSV check: compare active capital & theta against your latest Tastytrade open positions.

### Stage 6 — Historical Performance View (Archived XIRR / CAGR)

* **Objective:** Deliver View 3 with dollar-weighted archived rollups, ticker-grouped collapsible rows, `< 14d` short-hold badges on leg breakdowns, and the `XIRR` / `CAGR` toggle.  
* **Deliverables:**  
  * `HistoricalView` \+ archived leg/campaign analytics query.  
  * Closed-campaign count KPI (no LEAP basis sum).  
* **Acceptance & Verification Slice:**  
  * Playwright E2E slice for **Spec Test 8** \+ reconciliation test: no LEAP basis sum KPI, `XIRR`/`CAGR` toggle updates headers/values, and hand-worked check on at least one closed multi-leg campaign (e.g., `XLE #1`).  
  * Real-CSV check: verify archived closed campaigns roll up cleanly after a full exit.

### Stage 7 — Market Data Adapter & Quote Refresh (Offline-Safe)

* **Objective:** Add `POST /api/quotes/refresh` behind `QuoteProvider` with a local JSON/CSV fixture adapter first, then an optional live provider.  
* **Deliverables:**  
  * `QuoteRepo` \+ `QuotesSyncUseCase`.  
  * Graceful fallback when offline or rate-limited (never breaks CSV import or journal writes).  
* **Acceptance & Verification Slice:**  
  * Integration \+ E2E offline test: run quote refresh with network disabled and confirm cached marks, MA flags, triggers, and journal writes remain intact.  
  * Real-CSV check: verify unrealized P\&L updates cleanly after refreshing marks on imported positions.

### Stage 8 — E2E Regression Gate, Backups & Optional Cloud Mirror

* **Objective:** Consolidate Spec Tests 1–12 into a single CI-ready Playwright suite, enforce fixture hygiene, add local SQLite dump/restore scripts, and optionally wire Google Sheets mirror \+ Turso/Vercel deployment configs.  
* **Deliverables:**  
  * Full Playwright suite (`tests/e2e/spec-1-to-12.spec.ts`) reusing stage-level fixtures (`tests/fixtures/` for synthetic data; `fixtures/private/` gitignored for real exports).  
  * Local backup/restore script (`scripts/backup-sqlite.sh`) and optional GitHub Actions workflow.  
  * Optional `GoogleSheetsMirrorPort` (disabled unless credentials are provided).  
  * Environment-driven Turso/Vercel deployment notes (keeping local SQLite as default).  
* **Acceptance & Verification Slice:**  
  * Full local gate (`lint`, `typecheck`, `unit`, `integration`, `e2e`) plus a restore test from a snapshot into a fresh temp DB and a non-blocking Sheets mirror failure test.

---

## 3\. Future-Proofing for Background AI Agents & Auditable Tool Use

To let background agents inspect live data/signals and smartly rank or propose next actions in the **Daily Decision Queue**—without silently mutating trades or breaking local-first determinism—bake these seams into the design early:

### 3.1 Proposal-First Queue (Never Silent Mutations)

* **Separate Facts from Proposals:** Agents should write **proposals** (`agent_proposals`), not directly overwrite `campaigns.trigger_text`, `legs`, or `fills`.  
* **Human-in-the-Loop Triage:** In the Decision Queue, an agent surfaces a ranked suggestion (e.g., *"Roll XLI Jan \$146C → Feb \$149C for est. credit"* with confidence, urgency, and evidence snapshot), and you **Accept**, **Dismiss**, or **Snooze** it. Accepting can optionally append a dated entry to `journal_entries` with agent attribution.

### 3.2 Narrow, Read-Only & Guardrailed Tool Surface

* Expose **read tools** over the same `portfolioQueryUseCase` / repository ports (scoped by `portfolio_id` and returning `quote_cache` timestamps \+ signal freshness).  
* Expose **write/propose tools** exclusively through `src/application/` use cases (never raw SQL):  
  * `propose_queue_action` (creates/updates a pending triage proposal with rationale \+ signal hash)  
  * `draft_trigger_update` (stages a trigger edit for approval)  
  * `append_agent_journal_note` (explicitly tagged `actor_type = 'AGENT'`)  
  * **Hard boundary:** No autonomous brokerage order placement, and no unreviewed `fills` mutation.

### 3.3 Auditability & Idempotency Schema Additions (Additive Only)

* **`agent_runs`:** `id`, `portfolio_id`, `agent_id`, `model_or_version`, `trigger_source` (`CRON | WEBHOOK | MANUAL`), `signal_snapshot_hash`, `started_at`, `finished_at`, `status`, `summary`.  
* **`agent_proposals`:** `id`, `run_id`, `portfolio_id`, `campaign_id`, `proposal_type` (`ROLL_SHORT | SELL_SHORT | TRIGGER_ALERT | MONITOR`), `priority_score`, `rationale`, `evidence_json`, `status` (`PENDING | ACCEPTED | DISMISSED | SNOOZED | EXPIRED`), `dedupe_key`, `created_at`, `resolved_at`.  
* **`audit_events` (actor-attributed):** `id`, `actor_type` (`USER | AGENT | SYSTEM`), `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at`.  
* **Idempotency:** Dedupe proposals by `(portfolio_id, campaign_id, proposal_type, signal_snapshot_hash)` so repeated background runs do not spam the queue.

### 3.4 Queue Ranking & Stale-Signal Safety

* **Deterministic \+ Learned Ranking:** Compute a base deterministic score in `src/domain/` (DTE pressure, `shortLeg === null`, distance to `minShortStrike`, MA breaks) and let agent proposals add bounded priority/rationale—never hide `NO_SHORT` or breached-strike positions.  
* **Freshness Gates:** Attach `quotes_updated_at` and `signals_updated_at` to every proposal; automatically mark proposals `STALE` in the UI if underlying marks age past a threshold.

### 3.5 Where This Fits in the Progressive Plan

* **Stages 0–6:** Keep `actorType` / `source` fields optional or defaulted to `USER` / `CSV` in schemas and use cases so no big refactor is needed later.  
* **Stage 7 (Quotes & Signals):** Persist signal timestamps and `signal_snapshot_hash` alongside `quote_cache`.  
* **Post-Stage 8 (Agentic Slice):** Add `agent_runs`, `agent_proposals`, and `audit_events` via a single additive migration, expose MCP/JSON tool adapters over `src/application/`, and render a collapsible **Agent Suggestions** badge/drawer inside the Decision Queue.

---

## 4\. Recommended Feedback Loop During Real-CSV Testing

* Keep a `fixtures/private/` (gitignored) folder for anonymized or personal Tastytrade exports.  
* After each CSV import, inspect: (1) any `PICK_CAMPAIGN` rows, (2) post-close basis on multi-contract rolls, and (3) any `shortHoldFlag` legs before deciding whether to adjust matching heuristics.  
* Treat UI/workflow tweaks as cheap iterations on top of the frozen `src/domain/` contracts; only touch DB migrations when persisted fields actually change.