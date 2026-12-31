# PMCC Desk implementation readiness review

> **Historical review.** This records the findings before the clarification round. The [updated specification](PMCC%20Desk%20Complete%20Specification.md), [design](PMCC%20Desk%20Technical%20Design%20Document.md) and [plan](PMCC%20Desk%20Progressive%20Implementation%20Plan.md) supersede the recommendations below. See plan §3 for the remaining validation work.

Reviewed the working copy of the [product specification v1.1](PMCC%20Desk%20Complete%20Specification.md), [technical design v1.0](PMCC%20Desk%20Technical%20Design%20Document.md) and [progressive plan](PMCC%20Desk%20Progressive%20Implementation%20Plan.md).

**Start the local scaffold. Hold the ledger schema, importer and decision rules until the decisions below are settled.** The three views, navigation, local SQLite default, separation of the domain from I/O and incremental tests give a workable structure. Two implementations could still accept the same CSV and report different holdings, basis and actions.

The recommendations below are proposals for review. The existing documents remain unchanged.

## Decisions that affect the first migration and importer

| Question for the owner | Why it matters | Recommended starting point |
| --- | --- | --- |
| Can one account feed multiple portfolios? Can one execution be divided among them? | Spec §5.5 deduplicates within a portfolio. Importing the same account export into two portfolios would double the consolidated totals. | Identify executions within the broker account. Assign each once and permit audited reassignment. If splitting is required, store allocations whose quantities and net cash reconcile to the execution. |
| Will initial imports go back to each LEAP purchase and every subsequent roll? | The Stage 2 check uses 30–90 days. A close or roll can precede any known opening trade in that window. | Prefer full history. Stage unmatched rows for review with a reason. If opening balances are needed, define the as-of date, remaining quantity, original debit, prior realized credits and which historical metrics remain unavailable. |
| What defines a campaign when adding contracts, rolling the long, reopening a ticker or selling several short series? | Design §2.2 defaults to attaching to a single open ticker match. Design §4.2 and spec §6.2 assume a single current short. | Anchor a campaign to a long option series. A new long series starts a linked campaign. Match closes by exact contract and remaining quantity. Ask when ambiguous. Archive only when all legs are flat and all events resolved. |
| Which events must the first release account for automatically? | Plan Stages 1–2 require expiration and assignment. Design §4.1 describes only four trade actions. The spec assumes standard 100-share contracts. | Handle explicit worthless expirations as zero-proceeds closes. Route assignments, exercises, adjusted contracts and unmatched events to visible review until their cash and position effects can be represented. Distinguish unrelated account activity from unresolved PMCC events. |
| How should partial exits change the remaining basis and realized P&L? | Spec §6.2 divides historical credits by open quantity. The design's basis function takes only today's quantity. A partial close leaves both realized and open portions of the same leg. | Allocate opening cash and fees proportionally for identical contracts at weighted average cost. Apply realized short P&L at the long quantity then outstanding. Preserve earlier per-share basis snapshots. Include closed portions in campaign P&L exactly once. Confirm how to allocate credits when only some longs are covered. |

### Two examples to settle the accounting rules

1. Three LEAPs cost $10 per share. Closed shorts earn $300, reducing basis to $9. Sell one LEAP. Under the proposal, the two remaining contracts still have $9 basis. Recalculating with today's quantity produces $8.50. Another $100 realized on the two remaining contracts should bring basis to $8.50.
2. A short opened for $200 is bought back for $80 and its replacement sells for $150, all net of fees. The old short realized $120. The roll order generated $70 in net cash. Use the $120 for the basis reduction and keep $150 as the open short's credit. Confirm this interpretation of “or roll credit/debit” in §6.2.5.

## Decisions for the daily workbench

* **What earns an Action badge?** Define the actual roll conditions and thresholds, whether No Short counts, how partial coverage appears, and how simultaneous reasons are ordered. Specify whether a contingency is a note or an evaluated rule. Keep free text as a note unless structured conditions are defined. A missing quote should never imply Healthy.
* **What does harvesting trigger?** Spec §1.2 mentions triggers, §§2 and 5.2 describe an optional reference, and Test 6 asks for an N/A message where behavior says hidden. Separate showing the reference from enabling an alert. Define the comparison amount, whether it includes prior realized gains, applicable quantity, refresh timing and treatment of a zero floor. If alerts are enabled, require current marks and a positive floor. Store 50% as either 0.50 or 50 with explicit conversion. Design §4.1 defaults to 50 while §6.2.10 multiplies directly.
* **What data is available?** Identify a source for entry spot, current marks, Greeks and price history, required freshness and whether delayed quotes suffice. Design §4.1 defaults missing inputs to zero. Use nullable values, source and as-of time. Show unavailable or stale metrics and flag incomplete portfolio aggregates. Never mix sample quotes into real portfolios silently.
* **Which integrations are release requirements?** The spec lists live quotes, Sheets and GitHub Actions backups. The plan makes them optional. Confirm single-user local versus hosted use, mirror contents and where backups should live. Before hosting, define sign-in and ownership checks for reads and writes. For a local database, schedule backups where the file is accessible and verify a restore. Keep agent proposals separate from the initial release.

## Reconcile the XLI mockup before using it as a test

Using the inspector in §4.3 and formulas in §6.2, assume three contracts throughout, no partial long exits, fee-inclusive entries and basis reductions solely from realized shorts.

| Metric | Calculation | Result | Mockup |
| --- | --- | ---: | ---: |
| Realized short P&L | (11.13 − 9.21) × 300 | +$576 | — |
| Open long P&L | (9.45 − 11.13) × 300 | −$504 | — |
| Open short P&L | (2.10 − 1.18) × 300 | +$276 | — |
| Net campaign P&L | 576 − 504 + 276 | **+$348** | −$612 |
| Extrinsic paid | 576 ÷ ((11.13 − (143.84 − 135)) × 300) | **83.84%** | 91.7% |
| Remaining extrinsic per share | 9.45 − (141.20 − 135) | **$3.25** | $0.62 |
| Floor profit and 50% target | (146 − 135 − 9.21) × 300, then half | $537 and $268.50 | Off |

If the displayed values reflect other trades, include their fills in the example. Otherwise make the formulas authoritative and generate the queue, inspector and allocation rows from the same fixture.

## Technical design changes

1. **Prove the CSV contract first.** Obtain a redacted header and representative rows from overlapping exports, including split executions, a roll, fees and any lifecycle events. No CSV fixture is present in the repository. Spec §5.5 collapses distinct executions sharing order, contract and action. Stage 1 recognizes the problem. Prefer a stable broker execution ID if available. Test the fallback against identical-looking fills, missing order numbers and reordered exports. Flag uncertain collisions. Use the same identity for preview and commit.
2. **Make commit safe to replay.** In design §5, have the server verify the staged input, recompute matches against current state and validate portfolio, campaign, leg and remaining quantity together. Resolve same-batch opens before dependent closes and rolls, including reverse-ordered CSVs. Handle late history by rebuilding affected projections or requiring review. Only successfully inserted events may change quantities. A stale preview must never silently redirect a fill. A duplicate-only commit must create zero campaigns and leave balances unchanged.
3. **Support corrections at launch.** The spec allows reassignment and audited manual fills. Stage 2 promises them, but the API and UI omit the correction workflow and the audit table arrives after Stage 8. Add import provenance, reason, actor, timestamp and correction history when the first manual change is possible. Test a manual fill later appearing in a CSV. Preserve journal entries and prevent deletion of a portfolio from silently cascading through the ledger.
4. **Fix units and reporting conventions.** Define exact money precision, rounding and how price, fees and net cash reconcile. Retain execution timestamps and a canonical trade date. Resolve elapsed-time rounding in §6.3 versus calendar days in Stage 1. Use day units for XIRR. Test same-day flows, no unique solution, solver bounds and the 13/14-day boundary. Label the linear fallback separately from CAGR. Describe XIRR as money-weighted and drop the unqualified “conservative” wording. Specify the weighting for average extrinsic paid, the capital denominator after the last long closes and whether theta remains short-only as written.
5. **Align the screens and contracts.** Include closed-short history and sequential basis in the active view model and inspector. Choose ticker or sector grouping for Historical (§3 versus §5.4). Define focus when the last imported trade archives a campaign. Choose one database URL convention across the plan and correct the companion filenames.

## Changes to the implementation sequence

| When | What must be demonstrable |
| --- | --- |
| Stage 0 | Run a local shell, migration harness and synthetic data tests. Ignore private CSVs, databases, sidecar files, credentials and backups before using personal data. Verify the sample export format and agree on account, campaign and event ownership before finalizing tables. |
| Stages 1–2 | Test both worked examples, a partial short close, a full exit, an unsupported event, a mixed-account import attempt, overlapping files and two simultaneous commits. Reconcile quantities and net cash after each event. Verify rollback and replay preserve both totals and row counts. |
| Before Stage 3 | Move the fixture quote provider and missing/stale states forward from Stage 7. Supply a fixed clock and expected queue reasons. Stage 3 needs these inputs for the inspector, and Stage 5 needs them for theta. Keep live provider work in Stage 7 if acceptable for release. |
| Stages 4–6 | Start Test 2 with active campaigns in Stage 4. Extend it as Capital and Historical arrive in Stages 5 and 6. Check actual dollar values and rates across scopes. A full exit must move the campaign to Historical exactly once. |
| Stages 7–8 | Check refresh failure, recovery, persistence and a restore into an empty database. Verify required integrations individually. Run the original 12 UI tests alongside the new ledger and calculation tests. |

**First useful milestone** — Import one representative campaign into a scratch database, replay an overlapping export, verify the remaining contracts, basis and P&L by hand, then close it and reconcile the archived cash flows. This exercises the highest-risk assumptions before investing in all three views.
