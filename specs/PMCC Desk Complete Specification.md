# PMCC Desk — Complete Product, UI & Behavioral Specification

**Version:** 1.1 (Implementation Handoff — Full Formula Spec)  
**Date:** December 30, 2026  
**Target Stack:** Next.js (App Router) \+ Turso (SQLite / libSQL \+ Drizzle ORM) \+ Tailwind CSS  
**Optional Integrations:** Tastytrade CSV Import, Live Market Data / Quote Refresh, Google Sheets Read-Only Mirror, GitHub Actions SQLite Backup

---

## 1\. Executive Summary & Motivation

### 1.1 What PMCC Desk Is

**PMCC Desk** is a decision-focused portfolio and campaign workbench for managing **Poor Man's Covered Calls (PMCCs)**—diagonal debit spreads consisting of a deep-in-the-money Long LEAP call (typically $\geq 150$ DTE, $\sim 0.75\text{--}0.85\Delta$) paired with periodic short calls rolled for extrinsic decay.

### 1.2 Why We Are Leaving the Spreadsheet Paradigm

The prior Google Sheets tracker (`PMCC Tracker`) served as a working ledger, but it created structural friction as campaign count, multi-contract rolls, and new tickers grew:

1. **High Maintenance Overhead for New Tickers:** Adding a new ticker required duplicating `Template`, re-checking header KPI cell references, and verifying scripts/conditional formatting ranges.  
2. **Formula Fragility & `#REF!` Errors:** Cross-sheet rollups and dynamic campaign blocks risked broken references (e.g., `XLE` header `#REF!` cells).  
3. **Decision Friction:** A 31-column grid (`A:AE`) optimizes for accounting history, not daily execution ("Should I roll, sell a new short leg, hold, or do nothing today?").  
4. **Confusing / Premature Metrics:** Surface-level badges like a default `READY TO HARVEST` alert and a `Harvest / Basis` column obscured core decision gates (**Adjusted Cost Basis**, **Minimum Short Strike**, **Extrinsic Paid Off %**, **Theta Decay**, and **Underlying vs. Moving Averages**).  
5. **Multi-Basket Growth:** A single Tastytrade account may expand into multiple logical baskets or brokerage sub-accounts over time.

### 1.3 Core Design Principles

* **Ledger-First, Zero-Manual-Campaign-Editing:** Trades enter via Tastytrade CSV staging/import; campaigns are created, updated, rolled, and closed automatically with manual overrides only for campaign grouping/reassignment, metadata, or audit-traced manual fills.  
* **Three Purpose-Built Pillars:**  
  1. **Active Campaigns (Decision Workbench):** Daily action queue \+ deep campaign decision inspector \+ contingency triggers \+ decision journal.  
  2. **Capital Allocation & Risk:** Active-only capital exposure, concentration bars, theta, and basis summary (excluding archived profits).  
  3. **Historical Performance:** Archived campaigns only, with **XIRR** (default, more conservative cash-flow-weighted benchmark), **CAGR**, and linear short-leg guards.  
* **Multi-Portfolio Scoping:** Support **All Portfolios** (roll-up) and individual baskets/accounts (`portfolio_id`), with **All Portfolios** grouping the Daily Decision Queue by portfolio under collapsible headers.  
* **Optional, Quiet Harvest Reference:** Harvesting (closing the full diagonal at a target % of floor profit) is **off by default** and hidden when no short call is active.

---

## 2\. Complete Decision Ledger (From Discussion)

| Area | Agreed Decision | Implementation Impact |
| :---- | :---- | :---- |
| **Position Creation & Updates** | Tastytrade CSV staging/import creates new campaigns (including new tickers like `XLK`), attaches short calls, links rolls, handles partial closes, and deduplicates overlapping exports. | Never manually hand-edit trade rows; provide a Campaign Drawer / reassignment controls for edge cases. |
| **Annualized Returns** | Support **XIRR** (default/conservative), **CAGR**, and leg-level linear ROC. Flag short-hold legs (`days < 14`) so 3- to 7-day rolls do not fake triple-digit annualized yields. | Never simple-average sector CAGRs; use dollar-weighted portfolio rollups. |
| **Harvesting / Basis** | Remove the confusing `Harvest / Basis` column from campaign tables. Show sequential post-close **Adj. Basis** and **Ext. Paid %**, and place **Adj. Basis → Ext. Paid → Min Strike** on campaign headers. | Keep **Harvest Reference** as an optional, off-by-default strip inside the Decision Inspector (hidden when `shortLeg === null`). |
| **Information Architecture** | Split into 3 views: **Active Campaigns**, **Capital & Risk**, and **Historical**. Tuck CSV Import into a slide-over drawer. | Remove "Archived LEAP Basis Sum" KPI from Historical; replace with **Closed Campaigns** count. |
| **Multi-Portfolio** | Add `portfolios` basket switcher \+ **Add Portfolio** modal. When scope is `ALL`, group the Daily Decision Queue by portfolio. | Scope CSV import target portfolio and `dedupeHash` by `portfolio_id`. |

---

## 3\. Informal Key Workflows

1. **Morning / Daily Decision Pass:** Open **Active Campaigns**. If in `All Portfolios`, scan collapsible portfolio headers for action counts; filter by `All`, `Action`, or `No Short`. Click a campaign to inspect Adjusted Basis, Min Short Strike, Extrinsic Paid %, Theta Decay, and Spot vs. 20/50/200-SMA. Review/edit the Contingency Trigger and append a Decision Log note.  
2. **Periodic Trade Ingestion (CSV):** Click **Import CSV**, choose the target portfolio/basket, upload or paste a Tastytrade CSV (or pick a preset), review staged rows (new ticker creation, duplicate skips, multi-campaign `ATTACH` dropdowns), and **Commit**. Focus jumps to the newly created/updated campaign.  
3. **Portfolio Risk & Rebalancing Check:** Switch to **Capital & Risk** to verify active capital concentration, open P\&L, daily theta, and average extrinsic paid. Click any row to jump directly into that campaign's Decision Inspector.  
4. **Post-Mortem & Reporting:** Switch to **Historical** to inspect archived P\&L, closed campaign counts, and sector-grouped tables with **XIRR** / **CAGR** toggle.  
5. **Adding a Basket / Sub-Account:** Click `+` beside the portfolio switcher, create the basket, and scope subsequent imports/views to it.

---

## 4\. UI Design System & HTML/Tailwind Layouts

### 4.1 Visual Tokens

* **Dark-First Surfaces:** Canvas `bg-zinc-950`, cards/drawers `bg-zinc-900`, borders `border-zinc-800`, KPI wells `bg-zinc-950/70`, selected ring `border-emerald-500/60 ring-1 ring-emerald-500/20`.  
* **Typography:** Sans for prose/labels; `font-mono` for tickers, strikes, DTE, deltas, prices, basis, theta, percentages, and order IDs.  
* **Status Pills:** `WATCH_ROLL` (amber), `NO_SHORT` (sky), `HEALTHY` (emerald).  
* **Icons:** Inline SVGs (zero external icon-pack dependency required).

### 4.2 Global Shell & Scope Strip

```html
<header class="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
  <div class="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3 overflow-x-auto">
    <div class="flex items-center gap-3 shrink-0">
      <div class="flex items-center gap-2 font-semibold text-sm">
        <span>PMCC Desk</span>
      </div>

      <!-- Portfolio Switcher + Add Basket Modal Trigger -->
      <div class="flex items-center gap-1.5">
        <div class="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1">
          <select aria-label="Portfolio switcher" class="bg-transparent text-xs text-zinc-100 focus:outline-none">
            <option value="ALL">All Portfolios (2)</option>
            <option value="PF-CORE">Core Sectors (TT Main)</option>
            <option value="PF-BASKET2">Basket 2 — Defensives &amp; Growth</option>
          </select>
        </div>
        <button type="button" title="Add portfolio basket" class="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300">+</button>
      </div>

      <!-- 3 Core Views -->
      <nav class="flex items-center gap-1 bg-zinc-900 p-1 rounded-lg border border-zinc-800">
        <button type="button" class="px-3 py-1 rounded-md text-xs font-medium bg-zinc-800 text-white">Active Campaigns</button>
        <button type="button" class="px-3 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-zinc-200">Capital &amp; Risk</button>
        <button type="button" class="px-3 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-zinc-200">Historical</button>
      </nav>
    </div>

    <!-- Utility Actions -->
    <div class="flex items-center gap-2 shrink-0">
      <button type="button" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border border-zinc-800 bg-zinc-900 hover:bg-zinc-800">Import CSV</button>
      <button type="button" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border border-zinc-800 bg-zinc-900 hover:bg-zinc-800">Quotes</button>
    </div>
  </div>
</header>

<div class="border-b border-zinc-900 bg-zinc-950/70">
  <div class="max-w-7xl mx-auto px-4 py-1.5 flex items-center justify-between text-[11px] text-zinc-400">
    <div class="truncate">
      <span class="text-zinc-500 uppercase mr-1.5">Scope:</span>
      <span>Consolidated roll-up across 2 portfolios / security baskets</span>
    </div>
    <div class="font-mono text-zinc-500 shrink-0">4 active • 8 archived</div>
  </div>
</div>
```

### 4.3 View 1: Active Campaigns (Decision Workbench)

```html
<main class="max-w-7xl w-full mx-auto px-4 py-5 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
  <!-- Left: Daily Decision Queue (grouped by portfolio when scope === "ALL") -->
  <section class="lg:col-span-5 flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2">
      <div>
        <h1 class="text-sm font-semibold">Daily Decision Queue</h1>
        <p class="text-xs text-zinc-400">Select a campaign to inspect basis, decay &amp; triggers</p>
      </div>
      <div class="flex items-center gap-1 text-[11px]">
        <button type="button" class="px-2 py-1 rounded border bg-zinc-800 border-zinc-600 text-white">All</button>
        <button type="button" class="px-2 py-1 rounded border bg-zinc-900/50 border-zinc-800 text-zinc-400">Action</button>
        <button type="button" class="px-2 py-1 rounded border bg-zinc-900/50 border-zinc-800 text-zinc-400">No Short</button>
      </div>
    </div>

    <div class="rounded-xl border border-zinc-800/90 bg-zinc-900/30 overflow-hidden">
      <button type="button" class="w-full px-3 py-2 bg-zinc-900/90 hover:bg-zinc-800/70 flex items-center justify-between gap-2 text-left border-b border-zinc-800/70">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="text-xs font-semibold text-zinc-200 truncate">Core Sectors (TT Main)</span>
          <span class="text-[11px] text-zinc-500 font-mono">(3)</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">1 action</span>
        </div>
        <span class="text-[11px] font-mono text-zinc-400">$6,564</span>
      </button>

      <div class="p-2 flex flex-col gap-2">
        <button type="button" class="w-full text-left p-3 rounded-lg border bg-zinc-900 border-emerald-500/60 ring-1 ring-emerald-500/20">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-sm">XLI</span>
              <span class="text-xs text-zinc-400">3× 135C 2027-06</span>
            </div>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/15 text-amber-300 border-amber-500/30">Roll Short Call Soon</span>
          </div>
          <div class="mt-2.5 grid grid-cols-3 gap-2 text-xs">
            <div><div class="text-[10px] text-zinc-500 uppercase">Adj. Basis</div><div class="font-mono">$9.21</div></div>
            <div><div class="text-[10px] text-zinc-500 uppercase">Ext. Paid</div><div class="font-mono">92%</div></div>
            <div><div class="text-[10px] text-zinc-500 uppercase">Theta / Day</div><div class="font-mono text-emerald-400">+$156</div></div>
          </div>
          <div class="mt-2.5 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400 truncate">
            If XLI closes &gt; $145.50 before Jan 8, roll out &amp; up to Feb $149C for credit.
          </div>
        </button>
      </div>
    </div>
  </section>

  <!-- Right: Decision Inspector -->
  <section class="lg:col-span-7">
    <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-5 flex flex-col gap-5">
      <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800">
        <div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <h2 class="text-lg font-semibold">XLI Campaign (3 Contracts)</h2>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/15 text-amber-300 border-amber-500/30">Roll Short Call Soon</span>
          </div>
          <p class="text-xs text-zinc-400 mt-0.5">Industrials • Core Sectors (TT Main) • LEAP exp 2027-06-17 (169 DTE)</p>
        </div>
        <div class="text-right">
          <div class="text-[11px] text-zinc-400">Net Campaign P&amp;L</div>
          <div class="text-lg font-mono font-semibold text-rose-400">-$612</div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Adjusted Basis</div>
          <div class="text-base font-mono font-semibold mt-0.5">$9.21</div>
          <div class="text-[10px] text-zinc-500">vs $11.13 entry</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Min Short Strike</div>
          <div class="text-base font-mono font-semibold mt-0.5 text-amber-300">$144.21</div>
          <div class="text-[10px] text-zinc-500">LEAP + adj. basis</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Extrinsic Paid</div>
          <div class="text-base font-mono font-semibold mt-0.5 text-emerald-400">91.7%</div>
          <div class="text-[10px] text-zinc-500">Rem: $0.62</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Theta Decay</div>
          <div class="text-base font-mono font-semibold mt-0.5">+$156/d</div>
          <div class="text-[10px] text-zinc-500">16 DTE • Δ 0.31</div>
        </div>
      </div>

      <div class="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 flex flex-col gap-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-medium text-zinc-200">Underlying vs. Moving Averages</span>
          <div class="flex items-center gap-1.5 font-mono text-[11px]">
            <span class="px-1.5 py-0.5 rounded border bg-rose-500/10 text-rose-300 border-rose-500/25">↓ 20d</span>
            <span class="px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/25">↑ 50d</span>
            <span class="px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/25">↑ 200d</span>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
          <div><span class="text-[10px] text-zinc-500 block">ENTRY</span>$143.84</div>
          <div><span class="text-[10px] text-zinc-500 block">NOW</span>$141.20 <span class="text-rose-400">(-1.84%)</span></div>
          <div><span class="text-[10px] text-zinc-500 block">20-SMA</span>$142.80</div>
          <div><span class="text-[10px] text-zinc-500 block">50-SMA</span>$140.40</div>
          <div><span class="text-[10px] text-zinc-500 block">200-SMA</span>$134.90</div>
        </div>
      </div>

      <div class="px-3.5 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 text-zinc-400">
          <span class="text-zinc-300 font-medium">Harvest Reference</span>
          <span class="text-zinc-500">Off</span>
        </div>
        <button type="button" class="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-[11px] text-zinc-300">Show</button>
      </div>

      <div class="overflow-x-auto rounded-lg border border-zinc-800">
        <table class="w-full text-xs text-left">
          <thead class="bg-zinc-950 text-zinc-400 text-[11px]">
            <tr>
              <th class="py-2 px-3">Leg</th><th class="py-2 px-3">Expiry</th><th class="py-2 px-3">Strike</th>
              <th class="py-2 px-3">Delta</th><th class="py-2 px-3 text-right">Entry</th><th class="py-2 px-3 text-right">Mark</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-800/70 font-mono">
            <tr>
              <td class="py-2 px-3 font-sans text-zinc-200">Long LEAP (3×)</td>
              <td class="py-2 px-3">2027-06-17</td><td class="py-2 px-3">$135C</td><td class="py-2 px-3">0.77</td>
              <td class="py-2 px-3 text-right">$11.13</td><td class="py-2 px-3 text-right">$9.45</td>
            </tr>
            <tr>
              <td class="py-2 px-3 font-sans text-zinc-200">Short Call (3×)</td>
              <td class="py-2 px-3">2027-01-15</td><td class="py-2 px-3">$146C</td><td class="py-2 px-3">0.31</td>
              <td class="py-2 px-3 text-right text-emerald-400">$2.10</td><td class="py-2 px-3 text-right">$1.18</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 flex flex-col gap-2">
          <div class="text-xs font-medium">Contingency Trigger</div>
          <textarea rows="3" class="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-2 text-xs text-zinc-200">If XLI closes &gt; $145.50 before Jan 8, roll out &amp; up to Feb $149C for credit.</textarea>
        </div>
        <div class="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 flex flex-col gap-2">
          <div class="text-xs font-medium">Decision Log</div>
          <form class="flex gap-1.5">
            <input placeholder="Log hold, roll, or skip rationale..." class="flex-1 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200" />
            <button type="submit" class="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs">Add</button>
          </form>
          <div class="space-y-1.5 max-h-28 overflow-y-auto">
            <div class="text-[11px] text-zinc-300 bg-zinc-900/80 rounded px-2.5 py-1.5 border border-zinc-800/70">
              <span class="font-mono text-zinc-500 mr-1.5">2026-12-22</span>Holding Jan $146C through holiday drift; decay accelerating.
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</main>
```

### 4.4 View 2: Capital Allocation & Risk

```html
<main class="max-w-7xl w-full mx-auto px-4 py-6 flex-1 flex flex-col gap-5">
  <div>
    <h1 class="text-base font-semibold">All Portfolios — Capital Allocation &amp; Risk</h1>
    <p class="text-xs text-zinc-400">Active campaigns only; archived profits are excluded.</p>
  </div>

  <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Active Capital</div><div class="text-2xl font-mono font-semibold mt-1">$8,444</div></div>
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Open Net P&amp;L</div><div class="text-2xl font-mono font-semibold mt-1 text-rose-400">-$285</div></div>
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Est. Daily Theta</div><div class="text-2xl font-mono font-semibold mt-1 text-emerald-400">+$225/d</div></div>
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Avg. Extrinsic Paid</div><div class="text-2xl font-mono font-semibold mt-1">86.6%</div></div>
  </div>

  <div class="rounded-xl border border-zinc-800 bg-zinc-900 overflow-x-auto">
    <table class="w-full text-xs text-left">
      <thead class="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
        <tr>
          <th class="py-3 px-4">Ticker</th>
          <th class="py-3 px-4">Portfolio</th>
          <th class="py-3 px-4">Qty</th>
          <th class="py-3 px-4 text-right">Capital</th>
          <th class="py-3 px-4">Share</th>
          <th class="py-3 px-4 text-right">Adj. Basis</th>
          <th class="py-3 px-4 text-right">Min Strike</th>
          <th class="py-3 px-4 text-right">Ext. Paid</th>
          <th class="py-3 px-4 text-right">Net P&amp;L</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-zinc-800/80">
        <tr class="hover:bg-zinc-800/50 cursor-pointer">
          <td class="py-3 px-4 font-semibold">XLI</td>
          <td class="py-3 px-4 text-zinc-400">Core Sectors (TT Main)</td>
          <td class="py-3 px-4 font-mono">3×</td>
          <td class="py-3 px-4 text-right font-mono">$3,339</td>
          <td class="py-3 px-4 w-40">
            <div class="flex items-center gap-2">
              <div class="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden"><div class="h-full bg-emerald-400 w-2/5"></div></div>
              <span class="font-mono text-[11px] text-zinc-400 w-9 text-right">40%</span>
            </div>
          </td>
          <td class="py-3 px-4 text-right font-mono">$9.21</td>
          <td class="py-3 px-4 text-right font-mono">$144.21</td>
          <td class="py-3 px-4 text-right font-mono">92%</td>
          <td class="py-3 px-4 text-right font-mono text-rose-400">-$612</td>
        </tr>
      </tbody>
    </table>
  </div>
</main>
```

### 4.5 View 3: Historical Performance

```html
<main class="max-w-7xl w-full mx-auto px-4 py-6 flex-1 flex flex-col gap-5">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="text-base font-semibold">Historical Performance</h1>
      <p class="text-xs text-zinc-400">Archived campaigns only. XIRR is typically the more conservative cash-flow-weighted benchmark.</p>
    </div>
    <div class="flex items-center gap-1 bg-zinc-900 p-1 rounded-lg border border-zinc-800 text-xs">
      <button type="button" class="px-2.5 py-1 rounded bg-zinc-800 text-white">XIRR</button>
      <button type="button" class="px-2.5 py-1 rounded text-zinc-400">CAGR</button>
    </div>
  </div>

  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Archived Realized P&amp;L</div><div class="text-2xl font-mono font-semibold mt-1 text-emerald-400">+$2,468</div></div>
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Closed Campaigns</div><div class="text-2xl font-mono font-semibold mt-1">8</div></div>
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Portfolio XIRR (sample)</div><div class="text-2xl font-mono font-semibold mt-1">+78.4%</div></div>
  </div>

  <div class="rounded-xl border border-zinc-800 bg-zinc-900 overflow-x-auto">
    <table class="w-full text-xs text-left">
      <thead class="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
        <tr>
          <th class="py-3 px-4">Campaign</th><th class="py-3 px-4">Span</th><th class="py-3 px-4 text-right">Days</th>
          <th class="py-3 px-4 text-right">Basis</th><th class="py-3 px-4 text-right">Realized P&amp;L</th>
          <th class="py-3 px-4 text-right">ROC</th><th class="py-3 px-4 text-right">XIRR</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-zinc-800/70">
        <tr class="bg-zinc-900/90 hover:bg-zinc-800/60 cursor-pointer font-medium">
          <td colspan="6" class="py-2.5 px-4">▾ XLV (3)</td>
          <td class="py-2.5 px-4 text-right font-mono text-emerald-400">+$1,612</td>
        </tr>
        <tr class="text-zinc-300">
          <td class="py-2 px-4 pl-9 font-mono">XLV #1</td><td class="py-2 px-4 font-mono text-zinc-400">2026-03-10 → 2026-05-15</td>
          <td class="py-2 px-4 text-right font-mono">66d</td><td class="py-2 px-4 text-right font-mono">$3,480</td>
          <td class="py-2 px-4 text-right font-mono text-emerald-400">+$542</td><td class="py-2 px-4 text-right font-mono">15.6%</td>
          <td class="py-2 px-4 text-right font-mono">109.2%</td>
        </tr>
      </tbody>
    </table>
  </div>
</main>
```

### 4.6 CSV Import & Staging Drawer

```html
<div class="fixed inset-0 z-40 bg-black/60 flex justify-end">
  <div class="w-full max-w-2xl bg-zinc-900 border-l border-zinc-800 p-5 flex flex-col gap-4 overflow-y-auto">
    <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
      <div>
        <h2 class="text-sm font-semibold">Tastytrade CSV Import &amp; Staging</h2>
        <p class="text-[11px] text-zinc-400">Deduplicates by Order + OCC + Action, creates new ticker campaigns, and links rolls before commit.</p>
      </div>
      <button type="button" aria-label="Close import drawer" class="text-zinc-400 hover:text-white">×</button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label class="flex flex-col gap-1.5 text-xs">
        <span class="text-zinc-400">Target Portfolio / Basket</span>
        <select class="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100">
          <option value="PF-CORE">Core Sectors (TT Main)</option>
          <option value="PF-BASKET2">Basket 2 — Defensives &amp; Growth</option>
        </select>
      </label>
      <div class="flex flex-col gap-1.5 text-xs">
        <span class="text-zinc-400">Sample Tastytrade Presets</span>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" class="px-2.5 py-1.5 rounded-lg border text-[11px] bg-emerald-500/15 border-emerald-500/40 text-emerald-200">New Ticker (XLK)</button>
          <button type="button" class="px-2.5 py-1.5 rounded-lg border text-[11px] bg-zinc-950 border-zinc-800 text-zinc-400">Roll Short (XLI)</button>
          <button type="button" class="px-2.5 py-1.5 rounded-lg border text-[11px] bg-zinc-950 border-zinc-800 text-zinc-400">Attach Short (XLE)</button>
        </div>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between text-xs">
        <label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-dashed border-zinc-700 bg-zinc-950/70 text-zinc-300 cursor-pointer">
          <span>Upload .csv file</span>
          <input type="file" accept=".csv,text/csv" class="hidden" />
        </label>
        <span class="text-[11px] font-mono text-zinc-500">2 to apply • 1 duplicate skipped</span>
      </div>
      <textarea rows="4" aria-label="Tastytrade CSV payload" class="w-full rounded-lg bg-zinc-950 border border-zinc-800 p-2.5 font-mono text-[11px] text-zinc-200"></textarea>
    </div>

    <div class="rounded-xl border border-zinc-800 bg-zinc-950/60 overflow-x-auto">
      <table class="w-full text-[11px] text-left">
        <thead class="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
          <tr>
            <th class="py-2 px-3">Order / Ticker</th><th class="py-2 px-3">Action &amp; Leg</th>
            <th class="py-2 px-3 text-right">Qty @ Px</th><th class="py-2 px-3">Staging Match</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-zinc-800/70">
          <tr>
            <td class="py-2.5 px-3 font-mono"><div class="text-zinc-200 font-semibold">XLK</div><div class="text-zinc-500">TT-901 • 2026-12-30</div></td>
            <td class="py-2.5 px-3"><div class="font-mono text-zinc-200">BUY_TO_OPEN 205C</div><div class="text-zinc-500">exp 2027-09-17</div></td>
            <td class="py-2.5 px-3 text-right font-mono text-zinc-200">2× @ $28.40</td>
            <td class="py-2.5 px-3">
              <select class="rounded bg-zinc-900 border border-zinc-700 px-2 py-1 text-[11px] text-zinc-100">
                <option value="NEW_CAMPAIGN">Create New Campaign (XLK)</option>
              </select>
            </td>
          </tr>
          <tr class="opacity-55">
            <td class="py-2.5 px-3 font-mono"><div class="text-zinc-200 font-semibold">XLI</div><div class="text-zinc-500">TT-774 • 2026-12-11</div></td>
            <td class="py-2.5 px-3"><div class="font-mono text-zinc-200">SELL_TO_CLOSE 146C</div><div class="text-zinc-500">exp 2027-01-15</div></td>
            <td class="py-2.5 px-3 text-right font-mono text-zinc-200">3× @ $1.18</td>
            <td class="py-2.5 px-3"><span class="inline-flex px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">Duplicate (Skipped)</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between pt-2 border-t border-zinc-800 mt-auto">
      <button type="button" class="px-3 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-300">Cancel</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs font-medium text-emerald-200">Commit 2 Rows to Portfolio</button>
    </div>
  </div>
</div>
```

---

## 5\. Behavioral Specification

### 5.1 Portfolio Switching & Grouping

* Switching the header portfolio dropdown updates `portfolioScope` (`ALL` or a specific `portfolioId`).  
* When `portfolioScope === "ALL"`, the **Daily Decision Queue** groups campaigns by portfolio under collapsible headers showing name, count, action badge (if $>0$), and capital total.  
* When `portfolioScope !== "ALL"`, the queue renders a flat list for that basket.

### 5.2 Active Campaigns (Decision Workbench)

* Queue filters (`All`, `Action`, `No Short`) filter scoped active campaigns.  
* Selecting any campaign loads it into the **Decision Inspector**.  
* **Contingency Trigger** edits persist immediately to campaign state (and API in production).  
* **Decision Log** appends dated notes to the top of the campaign's journal.  
* **Harvest Reference** is hidden when `shortLeg === null`; when present, it is off by default and toggles between `Show` and `Hide`.

### 5.3 Capital Allocation & Risk

* Aggregates **Active Capital**, **Open Net P\&L**, **Est. Daily Theta**, and **Avg. Extrinsic Paid** over `scopedActive` only.  
* Shows a `Portfolio` column only when `portfolioScope === "ALL"`.  
* Clicking any row focuses that campaign and switches to **Active Campaigns**.

### 5.4 Historical Performance

* Aggregates **Archived Realized P\&L** and **Closed Campaigns** count over `scopedArchived` only.  
* Toggles between `XIRR` and `CAGR` across campaign rows and the portfolio summary card.  
* Ticker groups expand/collapse on header click.

### 5.5 CSV Import & Staging

* Computes `dedupeKey =` $portfolioId|${orderNo}\|$occSymbol|${action}\`\` (or `orderNo|occSymbol|action` in client preview).  
* Matching rows are marked `Duplicate (Skipped)` and excluded from commit.  
* New `BUY_TO_OPEN` LEAPs on unseen tickers default to `Create New Campaign`.  
* Multiple open campaigns on the same underlying surface a secondary campaign picker.  
* On **Commit**, applies actionable rows, records deduplication keys, focuses the last affected campaign, switches to **Active Campaigns**, and displays a confirmation toast.

---

## 6\. Analytics Math & Data Model (Turso / SQLite)

### 6.1 Cash-Flow & Sign Conventions

All dollar formulas assume standard **option contract multiplier** $M=100$ shares per contract and signed cash flows from the account's perspective:

* **Opening Debit (`BUY_TO_OPEN` LEAP):** `cash_total` $<0$ (entry price per share $P_{\text{leap,open}} = |CF_{\text{leap,open}}| / (Q_{\text{leap}} \cdot 100)$).  
* **Opening Credit (`SELL_TO_OPEN` Short):** `cash_total` $>0$.  
* **Closing Debit (`BUY_TO_CLOSE` Short):** `cash_total` $<0$.  
* **Closing Credit (`SELL_TO_CLOSE` LEAP):** `cash_total` $>0$.  
* **Fees / Commissions:** Included directly inside `cash_total` on ledger fills so realized P\&L is net of fees.

### 6.2 Active Campaign & Decision Formulas

1. **Active Capital Allocated (Dollars):** $$\text{Capital}_{\text{active}} = Q_{\text{leap,open}} \cdot P_{\text{leap,open}} \cdot 100$$ *(Uses open LEAP debit basis; excludes closed/archived campaigns.)*

2. **Closed-Leg Realized P\&L:** $$\text{P\&L}_{\text{leg,realized}} = \sum_{f \in \text{fills}(\text{leg})} CF_f$$

3. **Open-Leg Unrealized P\&L:** $$\text{P\&L}_{\text{leap,open}} = (m_{\text{leap}} - P_{\text{leap,open}}) \cdot Q_{\text{leap,open}} \cdot 100$$ $$\text{P\&L}_{\text{short,open}} = (P_{\text{short,open}} - m_{\text{short}}) \cdot Q_{\text{short,open}} \cdot 100$$ where $m$ is the mid/mark quote per share from `quote_cache`.

4. **Net Campaign P\&L (Active):** $$\text{P\&L}_{\text{campaign,net}} = \sum \text{P\&L}_{\text{leg,realized}} + \text{P\&L}_{\text{leap,open}} + \text{P\&L}_{\text{short,open}}$$

5. **Sequential Post-Close Adjusted Cost Basis (Per Share):** Start at $B_0 = P_{\text{leap,open}}$. After each closed short-call leg $k$ (or roll credit/debit) with net per-share cash harvested $\Delta c_k = \text{P\&L}_{\text{short},k} / (Q_{\text{leap,open}} \cdot 100)$: $${B}_{k}={B}_{k-1}-\Delta {c}_{k}$$

   &nbsp;Display $B_{\text{current}}$ on the campaign header and sequential ${B}_{k}$ on closed short-leg history rows.

6. **Minimum Short Strike (Break-Even Floor):** $$K_{\text{min}} = K_{\text{leap}} + B_{\text{current}}$$ *(Any short call struck $\ge K_{\text{min}}$ avoids locking in a below-basis assignment loss at LEAP strike $K_{\text{leap}}$.)*

7. **Initial LEAP Extrinsic & Extrinsic Paid Off %:** $$E_0 = \max\Big(P_{\text{leap,open}} - \max(S_{\text{open}} - K_{\text{leap}}, 0),\; 0\Big)$$ $$E_{\text{rem}} = \max\Big(m_{\text{leap}} - \max(S_{\text{now}} - K_{\text{leap}}, 0),\; 0\Big)$$ $$\text{ExtPaidPct} = \begin{cases} \dfrac{\sum_{k \in \text{closed shorts}} \text{P\&L}_{\text{short},k}}{E_0 \cdot Q_{\text{leap,open}} \cdot 100} \times 100, & E_0 > 0 \\ 0, & E_0 = 0 \end{cases}$$

8. **Estimated Daily Theta Decay (Dollars/Day):** $$\Theta_{\text{campaign}} = \begin{cases} \theta_{\text{short}} \cdot Q_{\text{short,open}} \cdot 100, & \text{short leg open} \\ 0, & \text{no short leg open} \end{cases}$$ *(Note: $\theta_{\text{short}}$ is stored as positive dollars-per-share decay for short calls so portfolio rollups sum cleanly.)*

9. **Underlying vs. Moving Averages:** $$\Delta S_{\text{pct}} = \frac{S_{\text{now}} - S_{\text{entry}}}{S_{\text{entry}}} \times 100, \qquad \text{flag}_{n} = \begin{cases} \text{ABOVE}, & S_{\text{now}} \ge \text{SMA}_{n} \\ \text{BELOW}, & S_{\text{now}} < \text{SMA}_{n} \end{cases} \quad n \in \{20, 50, 200\}$$

10. **Optional Harvest Reference (Off by Default; Short Leg Required):** $$\text{FloorProfit} = \max\Big(\big[(K_{\text{short}} - K_{\text{leap}}) - B_{\text{current}}\big] \cdot Q_{\text{leap,open}} \cdot 100,\; 0\Big)$$ $$\text{HarvestTarget} = \text{FloorProfit} \cdot \text{harvestTargetPct}$$

11. **Capital Allocation Portfolio Share %:** $$\text{Share}_{i} = \begin{cases} \dfrac{\text{Capital}_{i}}{\sum_{j \in \text{scopedActive}} \text{Capital}_{j}} \times 100, & \sum \text{Capital}_{j} > 0 \\ 0, & \text{otherwise} \end{cases}$$

### 6.3 Archived Annualized Return Formulas

1. **Holding Days & Short-Hold Guard:** $$D_{\text{leg}} = \max\Big(\text{round}\big((t_{\text{close}} - t_{\text{open}}) / 86400\big),\; 1\Big), \qquad \text{shortHoldFlag} = (D_{\text{leg}} < 14)$$

2. **Leg Linear Annualized ROC (Closed Legs):** $$\text{ROC}_{\text{leg}} = \frac{\text{P\&L}_{\text{leg,realized}}}{\text{Capital}_{\text{leap,campaign}}}, \qquad \text{AnnROC}_{\text{leg,linear}} = \text{ROC}_{\text{leg}} \cdot \frac{365}{D_{\text{leg}}}$$ *(UI rule: display `shortHoldFlag` warning badge when $D_{\text{leg}} < 14$ so 3- to 7-day rolls are not treated as sustainable CAGR.)*

3. **Campaign Realized ROC & CAGR:** $$D_{\text{camp}} = \max\Big(\text{round}\big((t_{\text{camp,close}} - t_{\text{camp,open}}) / 86400\big),\; 1\Big)$$ $$\text{ROC}_{\text{camp}} = \frac{\text{P\&L}_{\text{camp,realized}}}{\text{Capital}_{\text{leap,camp}}}$$ $$\text{CAGR}_{\text{camp}} = \begin{cases} \left(1 + \text{ROC}_{\text{camp}}\right)^{365 / D_{\text{camp}}} - 1, & 1 + \text{ROC}_{\text{camp}} > 0 \\ \text{ROC}_{\text{camp}} \cdot \dfrac{365}{D_{\text{camp}}}, & 1 + \text{ROC}_{\text{camp}} \le 0 \end{cases}$$

4. **XIRR (Dated Cash-Flow Internal Rate of Return):** Given pairs $(C{F}_{i},{t}_{i})$ of dated campaign (or portfolio) fills, solve for annualized rate $r>-0.99$ such that: $$f(r)=\sum\limits_{i}^{}\frac{C{F}_{i}}{(1+r{)}^{({t}_{i}-{t}_{0})/365}}=0$$

   * **Solver:** Newton-Raphson using derivative $f'(r)=\sum\limits_{i}^{}-\frac{{t}_{i}-{t}_{0}}{365}\cdot C{F}_{i}\cdot (1+r{)}^{-({t}_{i}-{t}_{0})/365-1}$, starting at ${r}_{0}=0.15$, tolerance $1{0}^{-7}$, max $100$ iterations.  
   * **Fallback:** If all cash flows share the same sign or Newton-Raphson fails to converge within bounds $[-0.99,10.0]$, fall back to bisection on $[-0.99,10.0]$; if still non-convergent, return `null` (display `—`).  
5. **Archived Portfolio Rollups (Dollar-Weighted — Never Simple-Averaged):** $$\text{PortfolioROC}_{\text{arch}} = \frac{\sum_{c \in \text{scopedArchived}} \text{P\&L}_{c,\text{realized}}}{\sum_{c \in \text{scopedArchived}} \text{Capital}_{c,\text{leap}}}$$

   * **Portfolio XIRR:** Solve XIRR over the union of dated cash flows $(C{F}_{i},{t}_{i})$ across all campaigns in `scopedArchived`.  
   * **Portfolio CAGR (Capital-Weighted Span):** Let $\bar{D} = \frac{\sum_c \text{Capital}_{c,\text{leap}} \cdot D_c}{\sum_c \text{Capital}_{c,\text{leap}}}$; apply the Campaign CAGR formula to $(\text{PortfolioROC}_{\text{arch}}, \bar{D})$.

### 6.4 Core SQLite Tables

* `portfolios(id, name, broker_account, notes, created_at)`  
* `campaigns(id, portfolio_id, underlying, label, status, leap_strike, leap_expiry, harvest_target_pct, trigger_text, opened_at, closed_at)`  
* `legs(id, campaign_id, side, occ_symbol, strike, expiry, opened_qty, open_qty, entry_price, source)`  
* `fills(id, portfolio_id, campaign_id, order_no, occ_symbol, action, qty, price, cash_total, fill_date, dedupe_hash, source)`  
* `journal_entries(id, campaign_id, entry_date, text, created_at)`  
* `quote_cache(occ_symbol, mark, delta, theta, underlying_price, sma20, sma50, sma200, updated_at)`

---

## 7\. End-to-End Acceptance Tests (Natural Language)

1. **Consolidated Queue Grouping:** Given `All Portfolios` is selected, the Daily Decision Queue displays collapsible portfolio headers with campaign counts, action badges, and capital totals; collapsing a header hides its campaign cards until expanded.  
2. **Portfolio Scoping Across Views:** Switching from `All Portfolios` to `Core Sectors (TT Main)` filters Active Campaigns, Capital & Risk, and Historical to that basket and updates the Scope strip.  
3. **Queue Filtering & Selection:** Clicking `Action` or `No Short` narrows the queue; clicking any campaign updates the Decision Inspector header, KPIs, MA strip, legs table, trigger, and journal.  
4. **Contingency Trigger Persistence:** Editing the Contingency Trigger textarea updates the preview snippet in the queue card and persists across view switches.  
5. **Decision Log Entry:** Submitting a note in the Decision Log prepends a dated entry to the active campaign and displays a confirmation toast.  
6. **Harvest Reference Visibility Rules:** For a campaign with an active short leg, Harvest Reference is off by default and toggles to show the floor-profit target; for a campaign with no short leg, it displays `N/A without active short leg` with no toggle button.  
7. **Capital & Risk Drill-Down:** Capital & Risk excludes archived P\&L; clicking a row switches to Active Campaigns with that campaign selected.  
8. **Historical XIRR / CAGR Toggle:** Historical shows Archived Realized P\&L and Closed Campaigns (no LEAP basis sum); toggling `XIRR` / `CAGR` switches the column header and values.  
9. **New Ticker CSV Staging & Commit:** Opening Import CSV, selecting `New Ticker (XLK)`, and committing creates an `XLK` campaign in the target portfolio, skips the duplicate `XLI` row, focuses `XLK`, and shows a toast.  
10. **Duplicate Re-Upload Idempotency:** Re-opening Import CSV with the same payload marks all previously committed rows as `Duplicate (Skipped)` and commits `0` new rows.  
11. **Multi-Campaign Disambiguation:** When `Attach Short (XLE)` is staged against a portfolio with multiple `XLE` campaigns, a secondary campaign picker appears so the user can select the target campaign.  
12. **Create New Portfolio Basket:** Submitting the `+` modal creates the basket, selects it in the switcher and CSV import target, and shows an empty-state prompt until trades are imported.