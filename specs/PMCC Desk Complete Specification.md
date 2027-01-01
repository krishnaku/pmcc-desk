# PMCC Desk — Product, UI and behavioral specification

**Version 1.5 · December 31, 2026**
[Technical design v1.4](PMCC%20Desk%20Technical%20Design%20Document.md) · [Implementation plan v1.4](PMCC%20Desk%20Progressive%20Implementation%20Plan.md)

## 1. Purpose and release scope

PMCC Desk helps one investor manage Poor Man’s Covered Calls across brokerage accounts. A campaign starts with a long call series and may include several simultaneous short calls. The daily workflow answers three questions. Which positions need attention? What can I sell against available contracts? At what net credit would I close each diagonal?

**CSV is the only source of financial data in the first release.** Start from an empty database with an unmodified supported transaction export. Import initial trades and subsequent activity the same way. The owner can select files, accounts, portfolios and proposed matches, then confirm. No typing, spreadsheet preparation, opening trade form or brokerage login is required for this workflow. Journal notes, account labels and policy settings are optional user input.

Develop locally using Next.js, TypeScript, Tailwind, Drizzle and SQLite. Preserve single-owner authenticated cloud access with Turso, responsive desktop, tablet and mobile views, automated backups and restore. Local operation needs no cloud configuration.

| Standalone release | Optional extensions after observing CSV use |
| --- | --- |
| Tastytrade transaction CSV, broker-neutral CSV, opening balances and corrections by CSV | Additional broker file formats such as Schwab and direct transaction sync |
| Three scoped views, group accounting, journal, triggers, targets and reviews | Automated monitoring of new market observations |
| CSV quote snapshots, on-demand screening and local alert instructions | Live quotes, scheduled chain scans and individually approved native alerts |
| Short and diagonal GTC calculations and manual execution at the broker | Order integration subject to a separate decision |

Support raw Tastytrade transaction exports through a dedicated reader. Keep business rules independent of the brokerage. Schwab and other accounts can use compatible mapped or neutral CSVs. Verify native formats against representative exports before claiming support. CSV and Excel remain report downloads. No Google Sheets, broker API, paid market feed or streaming service is required.

## 2. Account, campaign and position rules

| Entity | Ownership and behavior |
| --- | --- |
| Brokerage account | Created with a suggested, editable account name and optional brokerage label or masked reference. Owns recorded executions and one or more portfolios. Deduplicate across the entire account. |
| Portfolio | Belongs to one brokerage account and holds campaigns. Select a portfolio when importing. Reassign a campaign to another portfolio in the same account with a recorded reason. Its fills retain their identities. |
| Strategy history | Links successive LEAP generations on the same underlying. Show cumulative P&L alongside independent campaigns. Only include generations visible within the selected scope. |
| Campaign | One portfolio, underlying and long option series. Merge additional purchases of the identical series by default, preserving lots. Staging can create a separate campaign. A long roll starts a linked successor with fresh basis, return denominator and dates. |
| Purchase lot | Preserve quantity, actual opening debit, date and entry spot per purchase. Campaign entry is a quantity-weighted summary. |
| Contract group | Track the long contracts sharing an entry cost and the same realized premium history. A group has at most one active short series. Split groups to represent partial coverage, partial closes, different strikes or expirations. A common short execution can cover multiple groups via explicit allocations within a campaign. Flag cross-portfolio splits for reconciliation. |
| Diagonal | One covered group and its current short, matched one-to-one. Calculate and close each independently. An uncovered group retains its own history. |

A future **basket** is a reporting label that can group securities within a portfolio. It leaves portfolio assignments, trade matching and account-level deduplication intact.

Only committed CSV data and audited decisions about its allocation or supersession change positions. A quote, alert, calculated GTC price or expected expiration never changes the ledger. Flag excess shorts and carry stock resulting from exercise or assignment until resolved. Close a campaign only when all options and associated stock are flat and reconciliation is complete.

## 3. Main workflows

1. **Open an account and import CSV.** Use the account list or go straight to the only account (§5.1). Create accounts with Tastytrade, Schwab or Other, a suggested account name and a Default portfolio. No credentials or account number are required. From the dashboard, import one or more files for the current account. Confirm the expected format and applicable portfolio, review exceptions and commit. Remember confirmed mappings. Stage overlapping exports without requiring date ranges or edited files.
2. **Decide.** Review exceptions and harvest targets, inspect coverage and individual groups, run a short-call screen or choose to wait. Record a rationale and set a review date or trigger.
3. **Act.** Copy a calculated limit or alert condition for use in the brokerage platform. Place orders and configure notifications there. Check existing short-only GTC orders before a diagonal exit. Import the next transaction CSV to reflect fills.
4. **Review risk and history.** Drill into active exposure or compare closed campaigns and linked generations. Download the selected scope as CSV or Excel.

## 4. UI Design System & HTML/Tailwind Layouts

### 4.1 Visual Tokens

* **Dark-First Surfaces:** Canvas `bg-zinc-950`, cards/drawers `bg-zinc-900`, borders `border-zinc-800`, KPI wells `bg-zinc-950/70`, selected ring `border-emerald-500/60 ring-1 ring-emerald-500/20`.
* **Typography:** Sans for prose/labels; `font-mono` for tickers, strikes, DTE, deltas, prices, basis, theta, percentages, and order IDs.
* **Status Pills:** `REASSESS` (amber), `NO_SHORT` (sky), `HOLD` (emerald).
* **Icons:** Inline SVGs (zero external icon-pack dependency required).

### 4.2 Global Shell & Scope Strip

This sketch illustrates later workbench controls. Follow §5.1 for the home page and account dashboard. Keep cross-account choices out of the account’s portfolio selector.

```html
<header class="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
  <div class="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3 overflow-x-auto">
    <div class="flex items-center gap-3 shrink-0">
      <div class="flex items-center gap-2 font-semibold text-sm">
        <span>PMCC Desk</span>
      </div>

      <!-- Portfolio Switcher + Add Portfolio Modal Trigger -->
      <div class="flex items-center gap-1.5">
        <div class="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1">
          <select aria-label="Portfolio switcher" class="bg-transparent text-xs text-zinc-100 focus:outline-none">
            <option value="ALL">All Portfolios (2)</option>
            <option value="AC-MAIN">Main — all portfolios</option>
            <option value="PF-CORE">Core Sectors (Main)</option>
            <option value="PF-DEFENSIVES">Defensives &amp; Growth</option>
          </select>
        </div>
        <button type="button" title="Add portfolio" class="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300">+</button>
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
      <button type="button" class="px-2 py-1 text-xs">Export CSV</button>
      <button type="button" class="px-2 py-1 text-xs">Export Excel</button>
    </div>
  </div>
</header>

<div class="border-b border-zinc-900 bg-zinc-950/70">
  <div class="max-w-7xl mx-auto px-4 py-1.5 flex items-center justify-between text-[11px] text-zinc-400">
    <div class="truncate">
      <span class="text-zinc-500 uppercase mr-1.5">Scope:</span>
      <span>Consolidated roll-up across 2 portfolios</span>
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
          <span class="text-xs font-semibold text-zinc-200 truncate">Core Sectors (Main)</span>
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
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/15 text-amber-300 border-amber-500/30">Hold · 3/3 covered</span>
          </div>
          <div class="mt-2.5 grid grid-cols-3 gap-2 text-xs">
            <div><div class="text-[10px] text-zinc-500 uppercase">Adj. Basis</div><div class="font-mono">$9.21</div></div>
            <div><div class="text-[10px] text-zinc-500 uppercase">Ext. Paid</div><div class="font-mono">84%</div></div>
            <div><div class="text-[10px] text-zinc-500 uppercase">Net Theta / Day</div><div class="font-mono text-emerald-400">+$33</div></div>
          </div>
          <div class="mt-2.5 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400 truncate">
            If XLI closes &gt; $145.50 before Jan 8, review this diagonal.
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
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/15 text-amber-300 border-amber-500/30">Hold · 3/3 covered</span>
          </div>
          <p class="text-xs text-zinc-400 mt-0.5">Industrials • Core Sectors (Main) • LEAP exp 2027-06-17 (169 DTE)</p>
        </div>
        <div class="text-right">
          <div class="text-[11px] text-zinc-400">Net Campaign P&amp;L</div>
          <div class="text-lg font-mono font-semibold text-emerald-400">+$348</div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Adjusted Basis</div>
          <div class="text-base font-mono font-semibold mt-0.5">$9.21</div>
          <div class="text-[10px] text-zinc-500">vs $11.13 entry</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Strike threshold</div>
          <div class="text-base font-mono font-semibold mt-0.5 text-amber-300">$144.21</div>
          <div class="text-[10px] text-zinc-500">LEAP + adj. basis</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Extrinsic Paid</div>
          <div class="text-base font-mono font-semibold mt-0.5 text-emerald-400">83.84%</div>
          <div class="text-[10px] text-zinc-500">Rem: $3.25</div>
        </div>
        <div class="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800">
          <div class="text-[11px] text-zinc-400">Net Theta</div>
          <div class="text-base font-mono font-semibold mt-0.5">+$33/d</div>
          <div class="text-[10px] text-zinc-500">Long −$12 · Short +$45</div>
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
          <span class="text-zinc-300 font-medium">Diagonal exit · 65%</span>
          <span class="text-zinc-500">Reference $1,167 · Raw credit $9.6385</span>
        </div>
        <button type="button" class="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-[11px] text-zinc-300">Show calculation</button>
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
          <div class="text-xs font-medium">Contingency note</div>
          <textarea rows="3" class="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-2 text-xs text-zinc-200">If XLI closes &gt; $145.50 before Jan 8, review this diagonal.</textarea>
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
    <div class="p-4 rounded-xl bg-zinc-900 border border-zinc-800"><div class="text-xs text-zinc-400">Net Daily Theta</div><div class="text-2xl font-mono font-semibold mt-1 text-emerald-400">+$45/d</div></div>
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
          <th class="py-3 px-4 text-right">Threshold</th>
          <th class="py-3 px-4 text-right">Ext. Paid</th>
          <th class="py-3 px-4 text-right">Net P&amp;L</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-zinc-800/80">
        <tr class="hover:bg-zinc-800/50 cursor-pointer">
          <td class="py-3 px-4 font-semibold">XLI</td>
          <td class="py-3 px-4 text-zinc-400">Core Sectors (Main)</td>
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
          <td class="py-3 px-4 text-right font-mono">84%</td>
          <td class="py-3 px-4 text-right font-mono text-emerald-400">+$348</td>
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
      <p class="text-xs text-zinc-400">Archived campaigns only. XIRR uses dated cash flows.</p>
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
        <h2 class="text-sm font-semibold">CSV Import &amp; Staging</h2>
        <p class="text-[11px] text-zinc-400">Check execution history across the account and review group allocations.</p>
      </div>
      <button type="button" aria-label="Close import drawer" class="text-zinc-400 hover:text-white">×</button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label class="flex flex-col gap-1.5 text-xs">
        <span class="text-zinc-400">Account</span>
        <select aria-label="Brokerage account"><option>Main</option></select>
      </label>
      <label class="flex flex-col gap-1.5 text-xs">
        <span class="text-zinc-400">Default portfolio</span>
        <select class="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100">
          <option value="PF-CORE">Core Sectors (Main)</option>
          <option value="PF-DEFENSIVES">Defensives &amp; Growth</option>
        </select>
      </label>
      <div class="flex flex-col gap-1.5 text-xs">
        <span class="text-zinc-400">Sample CSV presets</span>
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
          <span>Choose CSV files</span>
          <input type="file" accept=".csv,text/csv" multiple class="hidden" />
        </label>
        <span class="text-[11px] font-mono text-zinc-500">1 to apply • 1 duplicate skipped</span>
      </div>
      <p class="text-xs text-zinc-400">Detected transaction history · Review matched rows below.</p>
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
            <td class="py-2.5 px-3 font-mono"><div class="text-zinc-200 font-semibold">XLK</div><div class="text-zinc-500">EX-901 • 2026-12-30</div></td>
            <td class="py-2.5 px-3"><div class="font-mono text-zinc-200">BUY_TO_OPEN 205C</div><div class="text-zinc-500">exp 2027-09-17</div></td>
            <td class="py-2.5 px-3 text-right font-mono text-zinc-200">2× @ $28.40</td>
            <td class="py-2.5 px-3">
              <select class="rounded bg-zinc-900 border border-zinc-700 px-2 py-1 text-[11px] text-zinc-100">
                <option value="NEW_CAMPAIGN">Create New Campaign (XLK)</option>
              </select>
            </td>
          </tr>
          <tr class="opacity-55">
            <td class="py-2.5 px-3 font-mono"><div class="text-zinc-200 font-semibold">XLI</div><div class="text-zinc-500">EX-774 • 2026-12-11</div></td>
            <td class="py-2.5 px-3"><div class="font-mono text-zinc-200">BUY_TO_CLOSE 146C</div><div class="text-zinc-500">exp 2027-01-15</div></td>
            <td class="py-2.5 px-3 text-right font-mono text-zinc-200">3× @ $1.18</td>
            <td class="py-2.5 px-3"><span class="inline-flex px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">Duplicate (Skipped)</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between pt-2 border-t border-zinc-800 mt-auto">
      <button type="button" class="px-3 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-300">Cancel</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs font-medium text-emerald-200">Commit 1 Row</button>
    </div>
  </div>
</div>
```


### 4.7 CSV import from an empty account

**Import CSV** belongs on the account dashboard, including its empty campaign state. Use the current account and show it in the preview. The account list has no import controls. Accept drag-and-drop or file selection. Identify transactions, opening balances and market observations by headers. For transactions, reuse the selected account’s brokerage format across portfolios. Default Tastytrade to native history and accounts without a supported native reader to neutral CSV. Allow a one-time neutral selection. If headers disagree, show the expected format and let the owner check the account or file before staging. Offer a dropdown for ambiguous formats and click-to-map columns for compatible unfamiliar files. Reuse confirmed mappings only for matching headers. Never require reformatting a supported export or generating IDs by hand.

Show a read-only preview with file and row references, signed cash, related roll or settlement legs, proposed campaigns, allocations, duplicate counts and unresolved rows. Expand exceptions first. Accept group suggestions, select another match or defer. No inline price, quantity, fee, date or quote edits. If a required fact is missing, identify the missing column or event and accept a replacement or additional CSV. Missing optional data leaves only dependent metrics unavailable.

### 4.8 Additional controls

The HTML sketches illustrate layout. Rows are excerpts. In the XLI example use December 30, 2026 as the observation date and per-share long-option theta values of −$0.04 for the LEAP and −$0.15 for the near call. The three paired contracts contribute −$12 and +$45 daily. Sections 5–7 govern behavior. On narrow screens stack the queue and inspector, retain filters and selection on back navigation, and keep tables scrollable with headers. All controls have keyboard access and visible focus. Show severity and freshness in text as well as color.

The inspector expands into a group table with quantity, purchase lot, short series, adjusted basis, minimum strike, target credits, current quotes, timestamps and group actions. Include closed-short history with basis after each close. Provide a settings panel, screen results, review-date picker, structured trigger editor, manual alert checklist and reconciliation drawer. Show pending, empty, offline, stale, failed-save and retry states. Keep sample imports confined to test/demo data.

## 5. Behavior

### 5.1 Navigation and scope

Home shows only account setup when empty, opens a sole account directly and otherwise displays the read-only Brokerage accounts table. Show **Add account** in the empty state or above the table. Use Account, Brokerage, Portfolios and Expected CSV format. Portfolios shows None, a single name or a count. Account links open the dashboard without a selection badge. **All accounts** always opens the list, including when there is just one account.

Keep Active Campaigns, Capital & Risk and Historical on the account dashboard. Default **All portfolios** to that account alone. Allow narrowing to any one of its portfolios. Preserve scope in the URL. A later consolidated view across accounts is separate from the dashboard’s All portfolios option. Group the consolidated queue by account then portfolio, the account queue by portfolio, and show a flat queue for one portfolio. Collapsible headers show active count, campaigns requiring action and active capital. Display both full counts and filtered counts when filtering. Creating a portfolio requires an account and selects the new portfolio for views and imports. Clear any out-of-scope selection on scope changes.

### 5.2 Daily decisions

Show all reasons on the campaign, including affected groups. Count each campaign once in Action. Sort by most urgent reason, earliest due date, ticker and campaign ID. The following order is the proposed initial priority.

| Reason | Queue behavior |
| --- | --- |
| Assignment with open stock, excess shorts, unresolved position or conflicting records | Action to reconcile. Suppress affected trade calculations until quantities and cash agree. |
| Diagonal at harvest target, structured trigger fired, review date reached | Action to review. A target crossing is an indication based on the displayed snapshot. |
| Short at its 50% target | Show target reached and prompt to verify the existing GTC. Do not assume a fill or suggest a duplicate order. |
| Available long contracts | Show uncovered count and a screening opportunity. The No Short filter includes partially covered campaigns. Waiting suppresses routine opportunities except on a new recovery signal. |
| Missing or stale data | Identify unavailable signals and last update. Continue date-based reviews. Never report an unavailable signal as healthy. |
| Otherwise | Hold. DTE, delta and moving averages alone do not generate unsolicited roll instructions. |

Provide All, Action and No Short filters. Selecting a campaign shows weighted summary metrics and independent group decisions. Net theta is the headline. Display long, short and net components, actual coverage, timestamped marks, underlying change from entry, and 20/50/200-session moving averages.

**Waiting.** Record when contracts became uncovered separately from when the user chose Wait. Set the review date to 14 calendar days from that choice, with global and campaign overrides. During waiting, a configured underlying recovery threshold can surface an early opportunity. With no recovery threshold, use explicit screening and the date. On the due date show Reassess unless coverage has been restored or the review rescheduled. Offer continued waiting, longer expirations, revised criteria or LEAP review. Journal each choice. Retain independent waiting dates when groups split.

**Journal and triggers.** Autosave contingency text with visible retry on failure. Append dated decision notes newest first. Free text is never executed. Allow multiple structured rules with a campaign or group, metric, comparison, threshold and optional expiry. Support price, date, DTE, delta, profitability and price versus SMA. Evaluate due dates on opening or resuming the app and at calendar changes while open. Evaluate quote conditions on newly supplied observations and closing-price rules on completed sessions. Support acknowledge, dismiss and snooze until a specified time. Log changes and firings. Acknowledge suppresses a repeat until reset, dismissal disables the rule, snooze reevaluates at its end.

### 5.3 Short-call screening

Run on demand for available contracts using candidates imported from option-chain CSVs. Show how many contracts were supplied. Screening a subset cannot establish the best strike in the whole market. Show quote source, as-of time, bid/ask/midpoint, spread, volume, open interest, delta, DTE, premium, normalized yields at bid and midpoint, target profit dollars and reasons for rank or exclusion. Start with configurable global preferences, with per-ticker premium and campaign screening overrides. Record the effective rules used.

| Criterion | Treatment |
| --- | --- |
| Eligible series | Standard 100-share calls on the same underlying. Proposed guard for new shorts is expiration strictly before the LEAP. Enforce available quantity and group minimum strike. |
| Premium | Require midpoint ≥ $0.50/share by default. If bid is lower than the minimum, flag that the limit may not fill. |
| DTE | Prefer 30–45 days. Allow shorter contracts. Exclude over 60 days unless explicitly overridden. |
| Call delta | Prefer 0.20–0.30 inclusive, then above 0.30 through 0.40. Other eligible deltas rank lower. Exclude above 0.45 unless explicitly overridden. |
| 30-day gross yield | Prefer ≥ 2.5%, accept ≥ 2% and below 2.5%, rank lower below 2%. Yield is a preference. |
| Liquidity | Prefer tighter spreads and flag wide markets using a configurable threshold. Display open interest and volume without hard exclusions. |

Proposed ranking within eligible contracts, in order, favors acceptable-or-better yield, preferred DTE, delta band, yield band, narrower spread, higher yield and contract symbol. Thus lower preferred delta wins when both candidates have adequate yield and similar expiry. Require positive DTE and valid, fresh, uncrossed two-sided quotes and delta for ranked snapshot results. Keep incomplete candidates separate with a reason. No streaming chain scan in this release.

### 5.4 Manual alerts and targets

Keep reminders and structured triggers in PMCC Desk. Show the last evaluation and market observation times. Reevaluate due dates and snoozes after downtime. Never infer intraday crossings between snapshots. Display **Met as of [time]** for an observed threshold and **Unknown** when required data is missing. Stale data can inform historical review only. No background price monitoring or external notification is promised in standalone mode.

Provide copyable alert instructions with instrument, field, operator, value and optional expiry. Users may record that they set or removed an alert externally. Label this status self-reported. Flag instructions needing review after a position changes. Preserve multi-leg conditions exactly and never claim that a broker supports them. No broker request is made.

Show short buyback and diagonal exit limits independently. Harvest calculations are always available for eligible groups, with optional detail disclosure. Show N/A on uncovered groups. Display a reminder to coordinate overlapping GTCs. The first release has no order submission or order-management path.

### 5.5 Ledger entry, imports and exceptions

- Each file has a format, source and data type. Support raw Tastytrade activity and broker-neutral exports. Additional CSVs can supply starting positions, historical closes, spot, marks, Greeks and candidate contracts. A trade-only import must work by itself. Show last import times and missing data by type. Never substitute an execution price for a current mark.
- A new brokerage account starts with its own identity. Existing campaigns retain their original account and history. For an existing position moved between brokers, flag possible overlap for review. Do not infer a sale, repurchase or realized return from a transfer. Automatic in-kind transfer matching is deferred.

- Saving a transaction preview leaves the ledger unchanged. Stage 1.1 shows the source values and units, mapped fields and diagnostics after reload. Keep each order leg and repeated row visible. Label pending unit conversions and missing optional facts separately. When the file omits account identity, use the selected account or an authorized first-run default. Never infer ownership from the filename.
- Allow inspection by broker order in transaction previews and committed history. From any row with an order reference, show all visible rows sharing that reference within the selected account and view. A single order can contain any number of legs and multiple fills per leg at different times. Preserve individual rows, including their source references and diagnostics. Leave rows without an order reference ungrouped. A shared order alone cannot establish a spread, roll, campaign or allocation.
- Stage per account. Verify the source account when present. Show new, merge, attach, pick, roll, duplicate, unrelated and unresolved rows with reasons. Preserve legitimate split fills, link dependent rows in the batch and require selection when multiple campaigns or groups qualify. A purchase on a previously closed ticker can start a new campaign.
- Prefer complete history. An opening-balance CSV records an effective instant, long lots, open short credits, quantities, prior realized results and supporting notes per group. Mark incomplete history. Hold overlaps at or before that instant for reconciliation. Replace a snapshot only after explicit review of a matching reconstructed ledger. Do not add both.
- Book ordinary expirations, assignments, exercises and related stock trades using actual events. Keep adjusted contracts, corporate actions and ambiguous stock allocations visible for manual reconciliation. Accept late history and corrections through additional CSVs. Match and confirm the affected original rows, preserving an audit trail. Reassignment can change grouping only. Preserve originals.
- Commit reviewed changes atomically. Report applied, skipped and unresolved counts. Focus the last affected campaign in Active or Historical as appropriate. Preserve focus on duplicate-only commits. Refreshing quotes or failing to find entry spot must never undo an import.

### 5.6 Risk, history and downloads

Capital & Risk includes active campaigns only. Show allocated long debit, concentration, open campaign net P&L, net theta with components, weighted extrinsic paid, basis and coverage. Show stock exposure separately so a zero-LEAP campaign with stock remains visible. Show account and portfolio columns in consolidated scope and portfolio in account scope. A row opens the inspector.

Historical groups closed campaigns by ticker, supports sector filtering and expandable leg history, and defaults to XIRR with a CAGR toggle. Show closed count and archived realized P&L. A linked timeline can also show active successors, clearly separating their current P&L from archived totals. No cross-scope leakage or double-counting linked campaigns.

**Export CSV** and **Export Excel** download the current report for the selected scope and filters, independent of collapsed rows. Include a generation time, reporting currency, masked account, portfolio, stable identifiers, metric units and freshness/completeness where applicable. CSV is a flat report. Excel is an .xlsx workbook with the same report and relevant group or leg detail. Keep the source database unchanged. Exclude secrets and private notes by default. Downloads are reports, separate from automatic backups.

## 6. Calculation contract

### 6.1 Cash, quantities and P&L

Use USD, signed net cash from the account perspective, positive quantity magnitudes, and multiplier M = 100 for supported options and 1 for stock. Buys consume cash, sales receive cash, and fees enter net cash exactly once. Keep gross execution price separately. Carry full precision through comparisons. Round for display and valid order increments only.

For each closed portion, realized P&L is allocated net opening cash plus net closing cash. For each open portion, unrealized P&L is allocated net opening cash plus signed marked value (positive long, negative short). Campaign net P&L is realized plus unrealized. For a complete history it must equal the sum of all net cash plus the marked liquidation value of remaining positions. An opening balance supplies prior realized results and remaining opening cash once. No adjusted basis subtraction in this P&L calculation.

Worthless expiration has zero settlement proceeds. For standard exercise or assignment, retire the options and book the corresponding shares and strike cash once. Under the proposed management reporting convention, recognize option premium on retirement, track resulting shares at strike and include subsequent stock cash and marks. Reconcile against the broker's combined cash and quantities. Treat unresolved settlements as incomplete. Tax-lot accounting is outside this report.

**Settlement example.** A $135 call bought for $11 and a $150 call sold for $2 are paired once. Short assignment creates −100 shares and +$15,000. A recorded long exercise creates +100 shares and −$13,500. With $900 net opening debit, the flat campaign realizes $600 before fees. Never assume exercise from assignment alone.

### 6.2 Group basis, risk and screening

For a group of Q long contracts with opening debit per share P, long strike K and cumulative allocated realized short P&L R in dollars:

- Adjusted basis B = P − R / (Q × M). Update on each realized short close, including losses, partial closes and the closing side of a roll. Snapshot each step. Split prior costs and R proportionally **before** changing group quantity. Keep siblings' per-share history unchanged. A new lot starts with its own debit and zero R.
- Strike threshold = K + B. Minimum listed strike is the lowest available strike at or above that threshold. Show the unrounded threshold when no chain is available and label a minimum from partial inputs as the lowest supplied qualifying strike. An open short's credit cannot lower it. If thresholds differ, show a range and individual values.
- Campaign basis and entry = respective quantity-weighted averages over open long groups. Active capital = sum of P × Q × M. Concentration = campaign capital / scoped active capital. Zero denominator gives N/A.
- Initial extrinsic per share E = max(P − max(entry spot − K, 0), 0). Current extrinsic = max(long mark − max(current spot − K, 0), 0). Extrinsic paid = R / (E × Q × M). Use the ratio of summed numerators to summed original extrinsic dollars across eligible open groups. Flag excluded groups. Zero or missing denominator gives N/A. Allow negative and above-100% results.
- Store entry spot per purchase. Prefer execution-time spot in the imported trade file, then nearest same-session observation in an imported market CSV, then imported same-day close. Otherwise show unavailable and permit later CSV enrichment. Save observation time and source, label estimates and preserve through refreshes. Missing spot only disables dependent metrics.
- Net daily theta = sum of signed open contracts × M × quoted theta per share per day, normalized to a long option. Reverse the sign for shorts exactly once. Stock contributes zero. Display separate long and short sums. Flag missing inputs and incomplete aggregates.
- Spot return = current spot / entry spot − 1. For each of 20, 50 and 200 completed trading sessions compare current spot with the mean of closing prices. Equality counts as above. Insufficient history gives N/A.
- Midpoint = (bid + ask) / 2. Relative spread = (ask − bid) / midpoint. Gross 30-day yield = premium / original long price × 30 / DTE. Show as percentages. Use the actual group's original gross price for screening. Never substitute adjusted basis. Reject nonpositive divisors.

### 6.3 Short and diagonal targets

Let S be the current short opening premium per share before fees. Default short profit fraction f = 0.50. Indicative GTC buyback debit = S × (1 − f). Gross target profit = S × f × Q × M. Compare the observed ask to the debit. Use net fills for accounting. This gross-price convention is a proposed default pending confirmation against an actual GTC.

For each covered group use the short's fee-adjusted opening credit per share C and strike J. The global harvest fraction h defaults to 0.65 with a campaign override. Record the effective fraction and inputs at exit.

| Metric | Formula per share |
| --- | --- |
| Net diagonal debit D | B − C |
| Reference Profit F | (J − K) − D |
| Harvest profit target | h × F |
| Indicative GTC closing credit | D + h × F |
| Estimated group P&L at quoted exit | long bid − short ask − D |

Multiply per-share profit by Q × M for dollars. Reference Profit is a benchmark and carries no guarantee. Prior realized short gains are already included in D. Exclude future closing fees from the indicative limit and label it. Round minimum credits upward and maximum debits downward to valid ticks when known. Suppress invalid limits and flag unknown tick rules. Show a harvest review when a fresh, time-aligned long bid minus short ask meets the credit target. This conservative estimate does not establish an executable spread or a fill. Disable harvesting for no short, F ≤ 0, nonpositive target credit or unresolved coverage. For stale data show calculated limits only, without a current crossing signal.

### 6.4 Historical returns

Use trade dates in the exchange calendar. Holding days = max(1, close date − open date) on calendar dates, independent of time of day and DST. Warn for closed legs held fewer than 14 days.

- Leg ROC = realized leg P&L / original long debit backing the closed quantity. Linear annualized ROC = ROC × 365 / holding days.
- Campaign capital for historical returns is total original long debit across purchases, retained after exit. Campaign ROC = total realized P&L / that capital. CAGR = (1 + ROC)^(365 / holding days) − 1 for positive growth factors. Otherwise show linear annualized ROC separately and mark CAGR unavailable.
- Archived scope ROC uses summed realized P&L divided by summed original debit. Apply the same CAGR formula using capital-weighted mean holding days and label it a weighted estimate.
- XIRR solves Σ CFᵢ / (1 + r)^((dateᵢ − date₀)/365) = 0 for dated net fills. Use the union of eligible archived flows for scope XIRR. Never average campaign rates. No fabricated dates or returns for incomplete opening balances. Show eligible counts and label incomplete totals.

### 6.5 Reference examples for tests

| Scenario | Expected result |
| --- | --- |
| XLI mockup, 3 identical longs at $11.13, R = $576, strikes $135/$146, spot $143.84 → $141.20, marks $9.45/$1.18, short sold at $2.10 | B = $9.21, threshold $144.21, open long −$504, open short +$276, net +$348, extrinsic paid 83.84%, remaining $3.25, F = $3.89/share, raw target credit $9.6385 |
| Five longs purchased at $10, split 2/2/1, realized shorts $300/$100/$0 | Group bases $8.50/$9.50/$10.00, weighted $9.20. Exit first pair and remaining average becomes $9.6667, with siblings unchanged. |
| Three $11 longs, $300 realized, then two new $9.50 longs | Weighted entry $10.40 and basis $9.80. Group bases $10 and $9.50. |
| One short sold for $200, repurchased for $80 and replaced for $150 | $120 realized, $70 roll cash. Only $120 reduces basis. |
| Three $135/$150 pairs, B = $9, C = S = $2, h = 65% | D = $7, F = $8, reference $2,400, target $1,560, exit credit $12.20 and separate short debit $1.00. |
| One $20 long, $0.45/$0.55 short quote, 30 DTE | $0.50 midpoint, 20% spread, 2.5% midpoint yield, 2.25% bid yield, execution warning. |

## 7. Acceptance tests

Tests 1–12 retain the original workflow numbering with updated behavior. Tests 13–24 cover the additional release requirements.

1. **Grouping.** Collapse a portfolio within an account and verify counts, capital and action totals stay correct.
2. **Scope.** Switch all → account → portfolio across all views. No hidden selection or totals leak from another scope.
3. **Selection.** All, Action and No Short filter correctly, including partial coverage. Selecting a row loads its groups and journal.
4. **Contingency.** Save text, reload, simulate a failed save and retry without losing edits.
5. **Journal.** Append two notes, reload and verify newest first and no duplicates.
6. **Harvest.** Verify the $12.20 example, trigger only at the threshold with fresh data, and show N/A on an uncovered sibling.
7. **Risk.** Exclude archived earnings, verify net theta and coverage, drill into the same campaign.
8. **History.** Switch XIRR/CAGR for rows and totals. Verify closed count, linked timeline, exclusions and the 13/14-day boundary.
9. **Import.** Stage a new XLK row with a previously imported XLI execution. Commit only XLK and focus it.
10. **Replay.** Repeat in the same and another portfolio of the same account. Zero new positions. An independent account may reuse the execution ID.
11. **Disambiguation.** Pick the correct XLE campaign and contract groups. Reject over-allocation or stale matches.
12. **Creation.** Add an account and portfolio, auto-select it and show an empty state.
13. **Lots.** Verify all §6.5 examples, including closing one group, splitting a partially closed short and preserving unaffected bases.
14. **Rolls.** Link a long successor, preserve independent returns and reconcile cumulative P&L. A short roll realizes only the old leg.
15. **Lifecycle.** Verify worthless expiry, exercise, assignment, stock settlement and final archive. Route adjusted contracts to review.
16. **Migration.** Reconcile an opening-balance CSV against late history. Replay a corrected file and overlapping exports from different formats without double-counting.
17. **Waiting.** Verify independent dates, early recovery, review on day 14, reschedule and clear on coverage.
18. **Screen.** Exercise all threshold boundaries, overrides, missing inputs, stale quotes and the midpoint warning.
19. **Triggers.** Evaluate price, date, DTE, delta, SMA and P&L rules. Verify snooze, reset, dismissal and duplicate suppression.
20. **Manual alerts.** Copy an exact condition, mark it set externally, change the position and verify a review prompt. Verify no broker connection or order action occurs.
21. **Snapshots.** Import marks, Greeks, candidates and daily closes by CSV. Verify entry spot precedence, historical immutability, net theta signs and stale states. Reopen after a review date and verify overdue reminders without inferred price crossings.
22. **Exports.** Parse CSV and XLSX, reconcile scoped rows and totals, preserve units and guard against spreadsheet formulas in text.
23. **Isolation.** Reject unauthorized reads, writes, downloads and ledger changes. Verify mobile navigation and keyboard access.
24. **Recovery.** Restore the scheduled backup into an empty database, reconcile accounts, open positions, journal, rules and local alert history.
25. **Standalone lifecycle.** From an empty database with external access disabled and no credentials or seeds, import the initial LEAP and short by CSV. Accept generated defaults using clicks alone. Verify basis and both limits without quotes. Import quotes and candidates, screen, then import roll and exit files, reload and export. Verify arithmetic and zero outbound provider calls.
26. **Broker portability.** Import equivalent histories in separate Tastytrade and Schwab accounts using a native Tastytrade CSV and a neutral CSV respectively. Compare group metrics and verify isolation. Repeat the neutral path without broker readers. No Schwab-specific CSV assumed.
27. **No rekeying.** Use an unmodified supported export from the first trade through overlapping updates. No typed values, edited files or mandatory journal notes. Reject direct financial writes and attempts to change staged amounts. Resolve an ambiguous match by selection. Missing facts require a supplemental CSV, with no fabricated values.
