# PMCC Desk — Technical Design Document

**Version:** 1.0  
**Date:** December 30, 2026  
**Companion Spec:** `pmcc-desk-complete-spec.md` (v1.1)  
**Target Runtime:** Next.js (App Router, TypeScript) \+ Turso (libSQL / SQLite \+ Drizzle ORM) \+ Tailwind CSS

---

## 1\. Architectural Goals & Design Principles

1. **Cohesive, Loosely Coupled Modules:** Every module owns one clear concern. Domain math and CSV parsing have zero React, Next.js, or database imports so they can be unit-tested in milliseconds.  
2. **Strict Separation of Concerns:**  
   * **Presentation / Views:** React components render view models and dispatch intents; they never run SQL, parse CSVs, or compute XIRR/basis.  
   * **Application / Use-Case Layer:** Orchestrates staging, campaign matching, idempotent commits, quote refreshes, and journal/trigger mutations.  
   * **Domain Models & Pure Engines:** Deterministic calculations (active basis, extrinsic payoff, theta, XIRR/CAGR, short-hold flags) and campaign state-machine rules.  
   * **Data Access / Persistence Layer:** Drizzle/libSQL repositories, schema definitions, transactional writes, and optional mirrors (Google Sheets) / backups.  
3. **Evolvability & Safe Change:**  
   * Multi-portfolio isolation via `portfolio_id` and portfolio-scoped deduplication hashes.  
   * Schema-validated API boundaries (Zod) and explicit DTO/ViewModel mappers so UI tweaks do not force DB migrations.  
   * Optional features (Harvest Reference, live quote provider, Sheets mirror) sit behind clean interfaces/ports.

---

## 2\. High-Level Visual Architecture

### 2.1 System & Layer Diagram

```
+-----------------------------------------------------------------------+
|                     PRESENTATION LAYER (Next.js UI)                   |
|  +-----------------+  +-----------------+  +-----------------------+  |
|  | Active Workbench|  | Capital & Risk  |  | Historical / Archive  |  |
|  | (Queue + Insp.) |  | (Exposure View) |  | (XIRR / CAGR Table)   |  |
|  +--------+--------+  +--------+--------+  +-----------+-----------+  |
|           |                    |                       |              |
|  +--------v--------------------v-----------------------v-----------+  |
|  | Drawers & Modals: CSV Staging Drawer | Add Portfolio Modal        |  |
|  +------------------------------+------------------------------------+  |
+---------------------------------|-------------------------------------+
                                  | HTTP JSON / Server Actions (Zod DTOs)
+---------------------------------v-------------------------------------+
|                    APPLICATION / USE-CASE LAYER                       |
|  +--------------------+  +--------------------+  +------------------+  |
|  | ImportUseCase      |  | CampaignUseCase    |  | QuotesSyncUseCase|  |
|  | (stage / commit)   |  | (trigger/journal)  |  | (cache refresh)  |  |
|  +---------+----------+  +---------+----------+  +--------+---------+  |
|            |                       |                      |           |
|  +---------v-----------------------v----------------------v---------+  |
|  | DOMAIN LAYER (Pure TypeScript — Zero DB / Zero React)            |  |
|  |  • csv/tastytradeParser.ts    • analytics/activeBasis.ts         |  |
|  |  • matching/campaignMatcher.ts • analytics/annualizedReturn.ts   |  |
|  |  • analytics/xirrSolver.ts    • policies/harvestPolicy.ts        |  |
|  +---------------------------------+--------------------------------+  |
+------------------------------------|----------------------------------+
                                     | Repository Interfaces (Ports)
+------------------------------------v----------------------------------+
|                 INFRASTRUCTURE / DATA ACCESS LAYER                    |
|  +--------------------+  +--------------------+  +------------------+  |
|  | Drizzle Repos      |  | MarketDataPort     |  | SheetsMirrorPort |  |
|  | (Turso / libSQL)   |  | (Quotes + SMAs)    |  | (Optional Sync)  |  |
|  +--------------------+  +--------------------+  +------------------+  |
+-----------------------------------------------------------------------+
```

### 2.2 CSV Ingestion & Commit Flow

```
Tastytrade CSV (.csv / paste)
       │
       ▼
[1. Pure Parser] ──► Normalized RawFill[] (validated with Zod)
       │
       ▼
[2. Dedupe Check] ─► Query existing dedupeHash in portfolio_id
       │
       ├── Match found ──► Mark SKIP_DUP (read-only in UI)
       │
       └── New fill ────► [3. Campaign Matcher]
                                │
                                ├── BTO LEAP + unseen ticker ──► NEW_CAMPAIGN
                                ├── 1 open campaign match  ──► ATTACH (default)
                                └── N open campaigns match ──► PICK_CAMPAIGN (user disambiguates)
                                │
                                ▼ (User reviews & clicks Commit)
                        [4. Transactional Commit]
                          • Insert fills (unique index guard)
                          • Upsert campaigns & legs
                          • Recompute cached snapshots / return focusId
```

---

## 3\. Repository Layout & Module Boundaries

```
src/
├── domain/                          # Pure TS — 100% unit-testable
│   ├── types.ts                     # Core entities, DTOs, status enums
│   ├── csv/
│   │   ├── tastytradeParser.ts      # RFC-aware CSV parser & normalizer
│   │   └── dedupeHash.ts            # Deterministic portfolio-scoped hash
│   ├── matching/
│   │   └── campaignMatcher.ts       # Staging suggestions & roll pairing
│   ├── analytics/
│   │   ├── activeBasis.ts           # Sequential adj basis, min strike, ext %, theta
│   │   ├── annualizedReturn.ts      # Leg linear ROC, short-hold flag, campaign CAGR
│   │   └── xirrSolver.ts            # Newton-Raphson + bisection XIRR engine
│   └── policies/
│       └── harvestPolicy.ts         # Optional harvest reference (off by default)
├── application/                     # Orchestration & transaction boundaries
│   ├── ports.ts                     # Repository, QuoteProvider, Mirror interfaces
│   ├── importUseCase.ts             # stageCsvImport(), commitStagedImport()
│   ├── campaignUseCase.ts           # updateTrigger(), addJournalEntry(), createPortfolio()
│   ├── portfolioQueryUseCase.ts     # Scoped ViewModels for Active, Allocation, Archived
│   └── quotesSyncUseCase.ts         # Refresh quote_cache & MA flags
├── infrastructure/                  # External I/O & persistence
│   ├── db/
│   │   ├── schema.ts                # Drizzle SQLite/libSQL tables & indexes
│   │   ├── client.ts                # Turso client factory
│   │   └── repos/                   # PortfolioRepo, CampaignRepo, FillRepo, QuoteRepo
│   ├── market/
│   │   └── quoteProvider.ts         # Live marks + SMA20/50/200 adapter
│   └── mirror/
│       └── googleSheetsMirror.ts    # Optional read-only Sheets export
├── app/                             # Next.js App Router (thin HTTP/RSC shell)
│   ├── api/
│   │   ├── portfolios/route.ts
│   │   ├── campaigns/route.ts
│   │   ├── campaigns/[id]/trigger/route.ts
│   │   ├── campaigns/[id]/journal/route.ts
│   │   ├── imports/stage/route.ts
│   │   ├── imports/commit/route.ts
│   │   └── quotes/refresh/route.ts
│   └── page.tsx                     # Loads initial scope & passes ViewModels
└── ui/                              # React presentation (no SQL, no math engines)
    ├── shell/AppShell.tsx           # Header, portfolio switcher, nav, scope strip
    ├── views/
    │   ├── ActiveWorkbenchView.tsx
    │   ├── CapitalRiskView.tsx
    │   └── HistoricalView.tsx
    ├── components/
    │   ├── DecisionQueue.tsx        # Grouped when scope === ALL, flat otherwise
    │   ├── DecisionInspector.tsx
    │   ├── MovingAverageStrip.tsx
    │   └── HarvestReferenceStrip.tsx
    └── drawers/
        ├── CsvImportDrawer.tsx
        └── AddPortfolioModal.tsx
```

---

## 4\. Data Models & Turso / Drizzle Schema

### 4.1 Relational Tables (`src/infrastructure/db/schema.ts`)

```ts
import { sqliteTable, text, integer, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";

export const portfolios = sqliteTable("portfolios", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  accountTag: text("account_tag").notNull().default("Tastytrade CSV Basket"),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const campaigns = sqliteTable(
  "campaigns",
  {
    id: text("id").primaryKey(),
    portfolioId: text("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
    underlying: text("underlying").notNull(),
    sector: text("sector").notNull().default("Imported ETF"),
    status: text("status").notNull().default("OPEN"), // OPEN | CLOSED
    leapStrike: real("leap_strike").notNull(),
    leapExpiry: text("leap_expiry").notNull(),
    entrySpot: real("entry_spot").notNull().default(0),
    entryLeapExtrinsicPerShare: real("entry_leap_extrinsic_per_share").notNull().default(0),
    harvestEnabled: integer("harvest_enabled", { mode: "boolean" }).notNull().default(false),
    harvestTargetPct: real("harvest_target_pct").notNull().default(50),
    triggerText: text("trigger_text").notNull().default(""),
    openedAt: text("opened_at").notNull(),
    closedAt: text("closed_at"),
  },
  (t) => [index("idx_campaigns_portfolio_status").on(t.portfolioId, t.status)]
);

export const legs = sqliteTable(
  "legs",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
    side: text("side").notNull(), // LONG_LEAP | SHORT_CALL
    occSymbol: text("occ_symbol").notNull(),
    strike: real("strike").notNull(),
    expiry: text("expiry").notNull(),
    openedQty: integer("opened_qty").notNull(),
    openQty: integer("open_qty").notNull(),
    entryPrice: real("entry_price").notNull(),
    openedAt: text("opened_at").notNull(),
    closedAt: text("closed_at"),
  },
  (t) => [index("idx_legs_campaign").on(t.campaignId)]
);

export const fills = sqliteTable(
  "fills",
  {
    id: text("id").primaryKey(),
    portfolioId: text("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
    campaignId: text("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    legId: text("leg_id").references(() => legs.id, { onDelete: "set null" }),
    orderNo: text("order_no").notNull(),
    occSymbol: text("occ_symbol").notNull(),
    underlying: text("underlying").notNull(),
    action: text("action").notNull(), // BUY_TO_OPEN | SELL_TO_OPEN | BUY_TO_CLOSE | SELL_TO_CLOSE
    strike: real("strike").notNull(),
    expiry: text("expiry").notNull(),
    qty: integer("qty").notNull(),
    price: real("price").notNull(),
    cashTotal: real("cash_total").notNull(), // Signed net of fees
    fillDate: text("fill_date").notNull(),
    dedupeHash: text("dedupe_hash").notNull(),
    source: text("source").notNull().default("CSV"), // CSV | MANUAL
  },
  (t) => [
    uniqueIndex("uq_fills_portfolio_dedupe").on(t.portfolioId, t.dedupeHash),
    index("idx_fills_campaign_date").on(t.campaignId, t.fillDate),
  ]
);

export const journalEntries = sqliteTable(
  "journal_entries",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
    entryDate: text("entry_date").notNull(),
    text: text("text").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("idx_journal_campaign_created").on(t.campaignId, t.createdAt)]
);

export const quoteCache = sqliteTable("quote_cache", {
  occSymbol: text("occ_symbol").primaryKey(),
  underlying: text("underlying").notNull(),
  mark: real("mark").notNull(),
  delta: real("delta").notNull().default(0),
  theta: real("theta").notNull().default(0), // Positive $/share decay for short calls
  underlyingPrice: real("underlying_price").notNull().default(0),
  sma20: real("sma_20").notNull().default(0),
  sma50: real("sma_50").notNull().default(0),
  sma200: real("sma_200").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
```

### 4.2 Domain ViewModels (UI Contracts)

* `ActiveCampaignViewModel`: `{ id, portfolioId, portfolioName, ticker, sector, contracts, status, tag, leap, shortLeg, spot, basis, harvest, trigger, journal }`  
* `AllocationSummaryViewModel`: `{ scopeLabel, totalCapital, totalOpenPnl, totalTheta, avgExtPaid, rows[] }`  
* `HistoricalSummaryViewModel`: `{ archivedPnl, closedCount, portfolioXirr, portfolioCagr, groupsByTicker[] }`

---

## 5\. API Contracts (REST / Route Handlers)

All endpoints validate inputs with Zod, return `{ ok: true, data }` or `{ ok: false, error: { code, message } }`, and enforce `portfolio_id` scoping.

| Method & Path | Purpose | Request Body / Query | Response (`data`) |
| :---- | :---- | :---- | :---- |
| `GET /api/portfolios` | List baskets & counts | — | `{ portfolios: PortfolioDto[] }` |
| `POST /api/portfolios` | Create basket | `{ name, accountTag?, notes? }` | `{ portfolio: PortfolioDto }` (`201`) |
| `GET /api/campaigns` | Fetch scoped ViewModels | `?portfolioId=ALL|PF-...&view=active|allocation|archived&metric=XIRR|CAGR` | `{ active[], allocation, archived }` |
| `PATCH /api/campaigns/[id]/trigger` | Update contingency trigger | `{ triggerText: string }` | `{ id, triggerText }` |
| `POST /api/campaigns/[id]/journal` | Append decision note | `{ text: string, entryDate?: string }` | `{ entry: JournalEntryDto }` (`201`) |
| `PATCH /api/campaigns/[id]/harvest` | Toggle optional harvest ref | `{ enabled: boolean, targetPct?: number }` | `{ id, harvestEnabled, harvestTargetPct }` |
| `POST /api/imports/stage` | Parse & match CSV (no DB write) | `{ portfolioId, csvText }` | `{ rows: StagedRowDto[], summary }` |
| `POST /api/imports/commit` | Commit staged rows in 1 tx | `{ portfolioId, rows: CommitRowDto[] }` | `{ committedCount, createdIds, updatedIds, focusCampaignId }` |
| `POST /api/quotes/refresh` | Refresh `quote_cache` for open legs | `{ portfolioId?: string }` | `{ updatedSymbols, updatedAt }` |

### 5.1 Error & Idempotency Semantics

* **Duplicate Fills:** `POST /api/imports/commit` uses `ON CONFLICT(portfolio_id, dedupe_hash) DO NOTHING` inside a transaction so concurrent or repeated uploads never corrupt balances.  
* **Ambiguous Campaign Matches:** `POST /api/imports/stage` returns `matchMode: "PICK_CAMPAIGN"` with `candidateCampaignIds` whenever `portfolioId + underlying` has $>1$ open campaign.  
* **Invalid Payloads:** Return `400 VALIDATION_ERROR` with field-level issues.

---

## 6\. Key Module Contracts & Extension Points

### 6.1 Pure Analytics Engine (`src/domain/analytics/`)

* `computeSequentialBasis(leapEntryPrice, closedShortFills, leapOpenQty)`: returns `{ currentBasis, minShortStrike, history[] }` where each closed short leg records its post-close basis snapshot.  
* `computeActiveCampaignMetrics(campaign, legs, fills, quotes)`: returns capital, unrealized P\&L, net P\&L, extrinsic paid %, theta/day, and MA flags.  
* `computeArchivedAnalytics(campaigns, fills, metricMode)`: returns per-leg linear annualized ROC \+ `shortHoldFlag` (`days < 14`), campaign ROC/CAGR/XIRR, and dollar-weighted portfolio XIRR/CAGR.  
* `solveXirr(cashFlows)`: Newton-Raphson with bisection fallback; returns `number | null`.

### 6.2 Optional Ports (Infrastructure)

* `QuoteProvider` interface (`fetchOptionAndTrendQuotes(occSymbols, underlyings)`): swap between simulated fixtures, delayed broker feeds, or cached snapshots without touching `QuotesSyncUseCase`.  
* `SheetsMirrorPort` interface (`pushSnapshot(snapshot)`): fire-and-forget or manual export after commit; failures surface as a non-blocking warning toast and never roll back SQLite commits.

---

## 7\. Testing Strategy & Seams

1. **Domain Unit Tests (Vitest / Jest — no DB, no DOM):**  
   * CSV parser handles quoted fields, commas, missing optional columns, and multi-contract rolls.  
   * Dedupe hash isolates identical `orderNo` across *different* `portfolioId` baskets while skipping duplicates *within* the same basket.  
   * Sequential basis & `minShortStrike` match hand-worked multi-roll fixtures.  
   * XIRR solver converges on standard dated cash flows, handles sign flips, and returns `null` on degenerate inputs.  
   * `shortHoldFlag` triggers strictly for `days < 14`.  
2. **Application Integration Tests (In-Memory SQLite / libSQL):**  
   * `ImportUseCase.commitStagedImport` creates new ticker (`XLK`) campaigns, attaches rolls, skips duplicates on re-commit, and rolls back on mid-batch failure.  
   * `CampaignUseCase` persists triggers and journal entries in chronological order.  
3. **UI / E2E Tests (Playwright):**  
   * Covers all 12 acceptance tests in `pmcc-desk-complete-spec.md`, including `ALL` portfolio collapsible grouping, Harvest Reference visibility rules, Capital & Risk drill-down, and `XIRR`/`CAGR` toggling.