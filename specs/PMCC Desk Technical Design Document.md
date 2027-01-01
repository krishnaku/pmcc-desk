# PMCC Desk — Technical design

**Version 1.4 · December 31, 2026**
[Product specification v1.5](PMCC%20Desk%20Complete%20Specification.md) · [Implementation plan v1.4](PMCC%20Desk%20Progressive%20Implementation%20Plan.md)

Product §§5–6 define behavior and calculations. This document defines persistence, concurrency, integration boundaries and the initial engineering defaults. Verify the data contracts in plan Stages 0 through 1.1 before freezing migrations.

## 1. Runtime and responsibilities

```
Browser → Next.js App Router → authenticated route handlers → application use cases
                                                              ↓
Transaction and balance CSVs → format readers → normalized events → ledger replay
Market and chain CSVs → snapshot store → valuations, screens and local signals
Scope and filters → Drizzle repositories → local SQLite or hosted Turso
Report selector → scoped query → CSV / XLSX download
Scheduled backup → private snapshot → isolated restore verification
```

Use TypeScript throughout. Keep Next.js and Tailwind in the web process. Local standalone operation uses a loopback-only server, SQLite and a local owner identity. No brokerage account number, provider credentials, network quotes, hosted database or background market worker is required. Permit the same CSV paths on hosted deployments with authenticated owner access. Real user inputs and test fixtures remain separate.

| Path | Responsibility |
| --- | --- |
| `src/domain/events`, `matching`, `ledger` | Validate canonical events, reconcile execution identities, build matches and replay allocations and basis snapshots. |
| `src/domain/analytics`, `policies` | Compute valuation, annual returns, screening, waiting, harvest, alerts and signal transitions. Inject time, settings and immutable quotes. No React, SQL, external I/O or implicit clock. |
| `src/application` | Stage and commit imports, reconcile balances, manage campaigns and alerts, evaluate triggers, build scoped view models and reports. Define typed ports here. |
| `src/infrastructure/db`, `imports`, `exports` | Drizzle and libSQL, Tastytrade and neutral CSV readers, header mappings, observation parser, CSV and Excel writers. |
| `src/app`, `src/ui` | Authenticated routes, Zod validation, scope strip, responsive views, drawers and forms. Render server calculations. |
| `scripts`, `tests` | Migrate, seed, preview, back up, restore, synthetic fixtures and verification. |

## 2. Storage contract

Use Drizzle migrations with the same libSQL dialect locally and remotely. `DB_URL` defaults to `file:./data/pmcc-desk.db` in standalone mode. Require explicit hosted URL and server-only `TURSO_AUTH_TOKEN` in hosted mode. Enable foreign keys on each connection and configure local WAL and busy timeout. Use short write transactions and version checks. Never hold a transaction open across broker calls.

### 2.1 Types and keys

Use SQLite `INTEGER PRIMARY KEY` for internal entity rows and matching integer foreign keys. Let SQLite assign row IDs. When PMCC Desk generates a reference intended to be stable outside the database, generate a UUID and store it in a separate unique text column such as `public_id`. Preserve those UUIDs through migrations and restores. Use them for durable API or export references. Broker IDs and source execution keys retain their original types and identity rules. Synthetic text keys are acceptable for fixtures, fixed configuration, or similarly clear exceptions. Explain the exception where it is used.

Use UTC instants with original offset retained at import, ISO exchange dates, positive integer quantities and explicit sides. Default date interpretation to America/New_York when the source contract establishes exchange time. Quarantine ambiguous dates. Day arithmetic uses UTC midnight of the exchange date. Store USD as scaled integers (proposed millionths), compute using decimal arithmetic and send exact decimal values as strings. Persist fractional targets in basis points, e.g. 6500 → 0.65. Split monetary remainders deterministically across stable allocation IDs. Preserve exact totals. Reject overflow or unsupported precision at validation.

All ledger descendants carry account identity. Enforce parent-child consistency using composite foreign keys such as `(account_id, campaign_id)` referencing a unique pair. Restrict destructive deletes. Account identity never depends on a mutable label. Store only masked identifiers for display. Apply visibility through the campaign's current portfolio when querying allocations.

### 2.2 Relational model

Columns below describe required data, including keys that must survive migrations. Add creation/update instants and revision counters where applicable.

Reserve basket for a future reporting label applied to securities within a portfolio. Portfolio IDs continue to scope campaign assignments and import targets. Execution identity stays scoped to the brokerage account.

| Tables | Data and invariants |
| --- | --- |
| `broker_accounts`, `portfolios` | Integer row IDs and unique UUID public references. Accounts have an owner, a required name (`account_name` in SQL, `accountName` in TypeScript and JSON), and optional brokerage label and masked reference. Use a forward migration to rename `broker_accounts.nickname` to `account_name` while preserving existing rows and relationships. Portfolios reference accounts by integer ID. Portfolio names are unique within an account. |
| `strategies`, `campaigns` | Strategy belongs to account and ticker. Campaign stores portfolio, strategy, optional predecessor, long instrument, label, sector, open/close instants, OPEN/CLOSED, history completeness, contingency text and policy overrides. Require same strategy on predecessor, no cycles. |
| `instruments` | Kind, underlying, right, strike, expiry, currency, multiplier and optional tick metadata. Key options by economic terms and deliverable, stocks by market and symbol. Store source symbols separately in `instrument_aliases` keyed by format and symbol. |
| `imports`, `staged_rows` | Target account for ledger files, input kind, source format, file digest, header signature, mapping version, parse version, stage revision, normalized row payload, provenance, disposition, decisions, resolution, expiry and commit receipt. Protect staged records and expire unused payloads. |
| `import_profiles` | Format, header signature, parser version, source-to-field mapping and last confirmed target. Allow selections from known columns and supported parsing conventions only. Never store invented values as defaults. |
| `ledger_events` | Immutable account event with execution key, nullable `order_ref` text and optional broker IDs, source, import row, timestamp, trade date, sequence, action, instrument, quantity, gross price, fees, signed net cash, linked settlement or correction. Unique `(account_id, execution_key)`. Order numbers may repeat or be absent. |
| `opening_balances`, `balance_groups` | As-of instant, reason, version, active/superseded, lots, remaining debit, open short credit, prior realized components and completeness. A baseline is distinct from dated executions. |
| `purchase_lots`, `contract_groups` | Lot references original purchase or balance, entry spot/time/source/estimate and cost. Group references lot, parent group, campaign, quantity, uncovered since, wait start and review date. Preserve closed and split groups for history. |
| `legs`, `allocations` | Option or related stock leg, campaign, instrument, side, times and quantities. Allocate each event to legs and groups with quantity, net cash and fee shares. Require allocations to reconcile to event totals. Stock may be campaign-level. Record explicit roll and settlement links. |
| `basis_history`, `target_snapshots` | Event, group, sequence, remaining quantity, cumulative realized short dollars, basis, effective rule version, fraction and exit inputs. Rebuild projections without altering original decisions. |
| `review_items`, `audit_events` | Entity, issue/reason, status, actor, time, before/after or referenced revisions and resolution. Record file decisions and allocation changes from the first import. Preserve historical revisions on reconstruction. |
| `settings`, `journal_entries`, `triggers` | Versioned global, ticker and campaign policies. Journal includes author, occurred and recorded times. Rule includes subject, metric, comparator, value, expiry, state, last evaluation and snooze. |
| `quotes`, `daily_closes` | Instrument, snapshot ID, source, market timestamp, receive time, source mode, bid, ask, last, optional mark, spot, IV, volume, OI, normalized delta/theta, session. Nullable inputs. Daily closes keyed by ticker, trading date and source. |
| `signals`, `alert_notes` | Local subject, rule/version, observation IDs, state, evaluation time, acknowledgement, exact alert instructions, owner-reported external status and review flag. No remote IDs or broker tokens required. |

Index campaign scope/status, canonical instrument, ordered account events, open groups, leg allocations, journal time, pending reviews and next trigger evaluation. Quote and aggregate fields must distinguish missing, stale and true zero.

Stage 1.0 uses the existing tables and §5 account routes. Distinguish home, the explicit account list and the account dashboard in the URL. On the dashboard resolve the account UUID under the current owner and validate any portfolio UUID against that account. All portfolios uses account scope, never global ALL. Stage 1.1 passes that account UUID and only a specifically selected portfolio UUID to staging. The expected format is display metadata until Stage 1.1.

### 2.3 Transaction staging in Stage 1.1

**Transaction reader selection.** Resolve the authorized account first. Map its stored brokerage label (trimmed, case-insensitive) to the registered native reader. Tastytrade defaults to native history. Accounts without a registered reader, including Schwab and unlabeled accounts, default to neutral CSV. Allow an explicit `format=neutral` for one upload without changing the account default. Apply the same rule in API and CLI across portfolios. Validate headers against the selected reader’s supported versions. Reject a mismatched layout with HTTP 400 `FORMAT_MISMATCH` and the expected format before writing. Never silently switch readers. Record the actual format and version on the batch. Brokerage selection affects parsing only.

One upload creates one preview. Resolve an authorized account before writing. Accept an optional portfolio within that account, enforcing the pair by composite foreign key. Use §2.1 keys and separate UUIDs for externally referenced batches and rows.

| Table | Stage 1.1 data |
| --- | --- |
| `imports` | Account, optional portfolio, masked file label, byte digest, input kind, format, ordered headers, header signature, parser and mapping versions, revision, creation and expiry times. The digest is indexed and may repeat. |
| `staged_rows` | Import FK, nullable `order_ref` text, one-based data record number excluding header, ordered original cell strings, versioned staged transaction JSON (nullable for invalid records), status and field diagnostics with reason codes. Unique per (import ID, record number). Derive account through the import. |

Store exact decimal strings in preview JSON, including trailing precision. Keep original cells alongside normalized strings. Scaled ledger storage applies downstream. Reject unreadable files, ambiguous headers and broken CSV framing before writing. For recoverable record errors retain the cells and mark the row invalid or unsupported. Write batch and rows in one transaction. A retry may create a separate preview. Preserve every occurrence until §3 identity review. Expire unused previews with their rows.

### 2.4 Order lookup across CSV readers

Map native `Order #` and neutral `order_ref` to the same queryable column. Preserve opaque text including leading zeros. Map absent or blank references to null. Retain the reference even on a flagged row when its column is identifiable. Use nonunique indexes on `staged_rows(import_id, order_ref)` and, from Stage 2, `ledger_events(account_id, order_ref)`. Never enforce one row per order, leg, timestamp or contract.

Build preview groups from exact non-null references within one import. Include singleton groups. Preserve source order within each group even when rows are interleaved. Membership describes the records present in this file and does not imply a complete order. Keep the flat row list authoritative.

On commit carry the reference onto each corresponding execution so lookup survives preview expiry. Expose account-scoped lookup across committed imports using the same exact reference and authorized portfolio visibility. Return each execution once with its source links, including when overlapping exports repeat a fill. Preserve any additional order evidence from a confirmed duplicate in its source links. Flag conflicting references for review. Treat matches as related records for inspection only, since brokers may reuse references.

## 3. Import and replay

1. **Normalize CSV.** Accept file uploads only. Classify each file as events, balances or observations. Validate file size, encoding, delimiter, header, quoting and row shape before matching. Prefer known format readers. Allow compatible unknown layouts through a reviewed header mapping. Require explicit selection on ambiguity. Return actionable file, row and field diagnostics. Parsers produce canonical events, groups or observations with source references. Normalize combined settlement rows only when the CSV unambiguously establishes the terms. Preserve unrelated items separately.
2. **Identify.** Prefer stable account and source-scoped execution IDs. Otherwise derive an identity from normalized timestamp, order if supplied, instrument, action, quantity, price, cash, fees and stable sequence where present. Compare multiplicity across exports, including between formats. Neither file order nor an order number alone identifies a fill. Hold ambiguous repeats and same-ID changes for review. A repeat observation at the same instrument, source and instant is a no-op if identical. Conflicts require reviewed supersession. Replays must not duplicate trigger firings.
3. **Match.** Replay in execution order with deterministic dependencies for same-instant opens, closes, replacements and settlements. Use exact series, open quantity and group identity. Default identical long purchases to merge with a new lot. A unique eligible group can be selected automatically. For ambiguous allocations require an explicit split or picker. Distinguish successor rolls from unrelated new campaigns. Unresolved items remain visible and block dependent events.
4. **Commit.** Use server-stored stage data, selected mappings and an idempotency key. Revalidate scope, quantities and revision inside one transaction. Reject changed matches with a conflict and fresh preview. Duplicate events never create campaigns or mutate positions. Commit eligible choices together with review records, projections, audit and receipt. Roll back on failure. A repeated request ID returns its receipt. A new staging of the same file reports zero new events.
5. **Reconcile.** Append corrections from a reviewed replacement CSV and link old and new rows. Never accept typed financial amendments. Allow metadata and allocation changes only within the original totals. Replay affected history after review, comparing before/after quantities, costs, settlements and P&L. Supersede an opening balance only when a full reconstruction reconciles or the owner explicitly resolves discrepancies. Preserve journal ownership, group lineage and historic settings. Flag affected local alert instructions for review. Never infer a position transfer from a second account or a matching ticker.

On a partial close, split the matched group before posting the event. Apportion prior basis inputs and opening cash exactly once. Apply the closing cash only to the retired portion. For a short-only close, the affected long contracts become available again. Split children inherit prior gains pro rata. Never divide all past gains by today's remaining quantity. A matched assignment of one call produces −100 shares at strike and one exercise produces +100. Account for fees and offsetting transactions once. Verify against real fixtures before enabling automatic settlement matching.

## 4. Calculation and query interfaces

- `replay(events, allocations, baseline, policyVersions)` returns lots, groups, open legs, stock, history and reconciliation items. New and existing imports use the same replay path.
- `valueCampaign(state, observations, asOf)` returns group metrics, realized and marked components, net theta, completeness, quote ages, limits and usable ticks. Use valid bid/ask midpoints for open P&L, falling back to an explicitly dated imported mark for indicative valuation only. Price harvest signals using executable-side estimates per product §6.3.
- `rankCalls(group, chain, settings, asOf)` returns eligible, excluded and incomplete lists with reasons and tie-break values. `evaluateRules(previous, metrics, date, policy)` emits transitions and next evaluation.
- `summarize(scope, view, filters, metric, asOf)` powers UI and exports from one consistent snapshot. Include account/portfolio IDs and labels, strategy and campaign IDs, groups and closed history, coverage, review dates, trigger state, scope counts, missing-data counts and valuation timestamp.
- `solveXirr(flows)` aggregates same-date net flows. Require at least two dates and both signs. Use Newton from 0.15 for at most 100 iterations, relative residual tolerance 1e−7 and bounds [−0.99, 10]. Check for sign-change brackets and use bisection on a valid bracket if Newton fails. Report a reason and null for a degenerate, ambiguous, out-of-range or nonconvergent result. Never hide excluded campaigns.

## 5. HTTP contracts

All routes below use `/api`. Resolve the local or authenticated hosted owner and authorize every selected resource. Use a single scope of ALL, account or portfolio for reads. Only concrete IDs for writes. Return `{ok:true,data}` or `{ok:false,error:{code,message,issues}}` except successful binary/text downloads. Use 400 for validation, 401/403 for access failures, 409 for stale decisions, 429 for throttling and 503 for unavailable dependencies.

| Method and path | Inputs → response |
| --- | --- |
| GET `/accounts` | Current owner → accounts with public UUID, `accountName`, brokerage, expected transaction format and portfolio names and public UUIDs. Return an empty list on first run. |
| POST `/accounts` | JSON with `brokerage` (Tastytrade, Schwab or Other) and optional `accountName` → created account including `accountName` and initial portfolio with public UUIDs. Resolve owner server-side, reject extra fields, store the canonical brokerage label, generate a distinct account name when omitted and insert the account and a portfolio named Default in one transaction. Permit multiple accounts at one brokerage. |
| GET/POST `/portfolios` | Scoped list or create by parent with optional generated name → IDs and counts |
| GET `/campaigns` | Scope, view, filter, metric, selection → scoped summary, rows, selection and as-of time |
| POST `/imports/stage` | Multipart CSV files, optional target IDs and mapping profile → stage ID, revision, normalized previews, candidates, warnings and totals |
| GET `/imports/{id}` | Authorized stage UUID → persisted revision, masked source, row counts and read-only rows with UUID, nullable `order_ref`, units, status and diagnostics in source order, plus `order_groups: [{order_ref, row_ids}]` referencing those UUIDs |
| GET `/accounts/{id}/executions?order_ref=…` | Stage 2. Authorized account UUID and exact nonblank order reference → matching committed executions with source links |
| POST `/imports/commit` | Stage ID, revision, match selections and request ID → applied/skipped/review counts, new and updated IDs, focus view and ID |
| POST `/reviews/{id}/resolve` | Staged CSV row IDs, resolution code, approved allocation choice and revision → reconciliation preview or confirmed audited result |
| PATCH `/campaigns/{id}` | Revision plus metadata, portfolio, contingency text or harvest override → updated projection |
| POST `/campaigns/{id}/journal`, `/groups/{id}/wait` | Note or review decision and date → entry and next state |
| GET/PATCH `/settings` | Scope and validated overrides → effective settings and version |
| POST `/campaigns/{id}/triggers`, PATCH `/triggers/{id}` | Rule or lifecycle command → state and next evaluation |
| POST `/groups/{id}/screen` | Snapshot ID, group and explicit overrides → ranked supplied candidates and exclusions |
| GET/POST `/alert-notes`, PATCH `/alert-notes/{id}` | Exact local instructions and owner-reported status → updated checklist. No provider calls. |
| GET `/exports` | Scope, view, filters, metric and csv/xlsx → authenticated attachment |

## 6. CSV contracts and adapter boundaries

### 6.1 Contracts

All economic inputs pass through the same CSV stage and commit boundary. Parse files on the server. Persist a source reference for every fact, including filename or masked label, file digest, row, format and mapping version. Each derived event references its source rows. Commit accepts only reviewed IDs and enumerated choices. Reject arbitrary event JSON, numeric field overrides or detached balance, quote and execution writes. The UI may propose a default account and portfolio, and must confirm ownership before commit. Quotes are keyed by instrument and observation time and can serve multiple accounts.

Support the following **neutral** headers and synthetic rows. These describe the normalized CSV formats. A native reader maps unmodified broker files without requiring these exact headers. Empty optional fields remain unknown. Parse decimal USD and exchange dates with explicit source timezone conventions.

```csv
event_id,occurred_at,action,underlying,kind,right,strike,expiry,multiplier,quantity,price,fees,net_cash,order_ref,related_event_id,entry_spot
F1,2026-12-01T10:00:00-05:00,BUY_TO_OPEN,XLI,OPTION,CALL,135,2027-06-17,100,3,11,0,-3300,,,143
F2,2026-12-02T10:00:00-05:00,SELL_TO_OPEN,XLI,OPTION,CALL,150,2027-01-15,100,3,2,0,600,,,
```

Use stable event IDs and related IDs for settlement or roll rows when supplied. If absent, use §3 without prompting for IDs. Actions include BUY_TO_OPEN, SELL_TO_OPEN, BUY_TO_CLOSE, SELL_TO_CLOSE, EXPIRE, ASSIGN, EXERCISE, STOCK_BUY and STOCK_SELL. Use CALL for the option right. Stock rows omit option terms. Require positive quantity, nonnegative fee magnitude and signed cash, reconciling the price calculation. Represent assignment/exercise as retirement plus linked stock movement. A reader may derive the linked stock movement from a complete combined CSV record. Check for separately reported stock rows first. A single commit applies both or neither.

```csv
observed_at,underlying,kind,right,strike,expiry,multiplier,bid,ask,mark,spot,delta,theta,volume,open_interest,close
2026-12-03T11:00:00-05:00,XLI,OPTION,CALL,135,2027-06-17,100,12,12.10,,144,0.80,-0.04,,,
2026-12-03T11:00:00-05:00,XLI,OPTION,CALL,150,2027-01-15,100,1.05,1.15,,144,0.30,-0.15,,,
```

For these synthetic rows, in a fresh account with all three contracts paired, opening cash is −$2,700. Midpoints of $12.05 and $1.10 yield +$585 marked P&L and +$33 daily net theta. At 65%, the harvest credit is $12.90. The observed $10.85 spread falls short of that target. No quote lookup is necessary.

Observation kinds OPTION, STOCK and DAILY_CLOSE cover held positions, candidate options and historical inputs. Validate timestamp, option identity and units. Reject crossed quotes and invalid values. Show missing fields as unavailable. One mark can value a leg but cannot stand in for bid, ask or delta. Use one snapshot for paired exits, with compatible observation times. Reject silent overwrites by older observations. Preserve original rows and record supersession links to imported corrections.

Evaluate date reminders on app open/resume and day rollover. Recompute price rules on observation commit and show the as-of time. Persist one firing per false-to-true transition and do not treat a missing observation as a reset. Default to snapshot-only evaluation, with prior-session data restricted to history and no claim that any observation is streaming. Recheck freshness before displaying a current result. Preserve explicit historical screen results with their timestamps.

### 6.1.1 Tastytrade transaction history → neutral transaction preview

**Evidence.** A private single-underlying history inspected on December 31, 2026 contained 15 USD equity call trades in descending time order. There were two buys to open, six sells to open, six buys to close and one sale to close. Four of 11 orders each had two rows at the same instant. This verifies the layout for those trades only. Mixed underlyings, overlapping files, adjusted contracts, settlements, stock and non-trade activity still need representative exports for native verification.

Recognize this version by the complete set of unique column names. Bind by name and retain the original order. Use a CSV reader that handles quoted thousands separators, CRLF and a final record without a newline. Validate grouping before removing numeric separators. Preserve embedded symbol spaces. Use the structured columns for each row and flag conflicting terms. Never extract financial values from prose.

| Native columns | Neutral fields or retained evidence |
| --- | --- |
| Date | `occurred_at` from offset timestamp (±HHMM → ±HH:MM). Retain the offset and UTC instant. Both −0500 and −0600 occur. |
| Type, Sub Type, Action | Require Trade for this mapping. Copy the four §6.1 open/close action codes to `action`. Check the spaced subtype agrees. |
| Instrument Type, Underlying Symbol | Equity Option → `kind=OPTION`. Map `underlying` per record. |
| Symbol, Root Symbol, Description | Retain padded option alias, root and description as evidence. Flag unexpected root or series discrepancies for review. |
| Expiration Date, Strike Price, Call or Put, Multiplier | `expiry` from M/D/YY to ISO date (20YY for this layout, check against option symbol), exact `strike`, `right=CALL`, `multiplier=100`. Hold unsupported terms. |
| Quantity | Positive whole contracts → `quantity`. Side comes from action. |
| Average Price, Value | Signed USD per contract → `average_price_per_contract`. Signed gross USD for the row → `gross_value`. Defer neutral `price`. |
| Commissions, Fees | Retain separate signed row amounts as `commission_cash` and `fee_cash`, including thousandths. Defer neutral `fees`. |
| Total, Currency | Copy signed reported `net_cash` exactly. Validate USD and retain currency. Hold other currencies. |
| Order # | Map to `order_ref` for order lookup per §2.4. |

**Stage 1.1 API.** Accept one multipart transaction CSV, scope IDs and the optional neutral format choice in §2.3. Both readers emit the §6.1 transaction fields plus a source details object containing the evidence above. Neutral CSV supplies per-share `price` and combined nonnegative `fees` directly. For native rows leave both null with explicit pending conversion diagnostics. Mark structurally valid rows `parsed`, including those pending conversion. Missing required source fields are errors. Native `event_id`, `related_event_id` and `entry_spot` remain unknown. No execution sequence or account column is supplied. No additional financial input is needed to stage these trades. Return the stored preview with row counts only. Candidates and financial totals arrive later. This intermediate record cannot be submitted as a canonical event.

**Stage 1.2 conversion.** For these trades use the absolute average price divided by multiplier for the positive per-share price. Check signed gross against action, quantity and contract price. Negate the sum of the two signed charges for neutral fees. Flag unexpected signs. Five source rows have sub-cent fees while Total is cent precision. Preserve reported Total as authoritative cash. Accept a difference from gross plus signed charges strictly below half a cent when Total is cent-reported, retaining the residual for audit. Apply the same check to equivalent neutral rows. Hold ties and larger discrepancies for review pending more evidence. Never subtract charges from Total again.

### 6.2 Opening balances and amendments

Prefer complete transaction history. For migration only, accept an as-of position CSV with one record per homogeneous group. Covered and uncovered portions use separate rows. The following synthetic snapshot represents the two trade rows above as an alternative baseline. Never count it alongside those trades.

```csv
as_of,group_ref,underlying,long_strike,long_expiry,quantity,multiplier,long_debit_total,prior_short_pnl,short_strike,short_expiry,short_credit_total,entry_spot
2026-12-02T16:00:00-05:00,G1,XLI,135,2027-06-17,3,100,3300,0,150,2027-01-15,600,143
```

Debit and credit totals are positive magnitudes net of fees. Prior realized short P&L is signed. Missing cost or premium history stays unknown and suppresses dependent calculations. Store original supporting data when present. Suppress dated returns until the history is adequate. Prefer full trade reconstruction for missing stock history. Require explicit reconciliation when a file overlaps a baseline. Correct an erroneous fact by importing a corrected CSV and confirming its row linkage. Omission from a later export never deletes an earlier execution.

### 6.3 Extension boundary

- The standalone release includes neutral CSV and native Tastytrade transaction CSV readers. A `TradeFileReader` accepts file content and returns staged transactions, source references and diagnostics. A separate normalization step produces canonical events after unit and cash checks. Isolate broker parsing in the file reader. A future Schwab reader must pass the same fixture suite before advertising native file support. The provider label never selects business rules.
- If demand justifies it, consider a read-only `MarketDataSource` only after revisiting the CSV-only requirement. A single source can serve holdings across different brokerages. Keep auth, symbology, entitlements, refresh and streaming in its adapter. Never require a broker-specific SDK, token or worker at startup.
- Evaluate transaction synchronization, native alerts and execution as separate future decisions. No remote alert routes, broker credentials, order submission or background market subscriptions in the standalone release. Do not translate saved notes into external actions when enabling an adapter later.
- Authorize every request, check origin and request integrity for writes and keep secrets out of client assets, logs and reports. Explicitly separate local loopback and hosted modes. Require server-side sign-in with a single-owner allowlist for hosting. Fail closed on missing hosted authentication.

## 7. Exports and operational recovery

Generate reports server-side with a read-consistent timestamp and matching filter predicate. CSV uses UTF-8, quoted cells as needed, ISO dates and explicit percent units. Emit spreadsheet text as literal strings, neutralizing formula prefixes including after leading whitespace in CSV. Preserve negative numbers as numbers. XLSX uses typed values and percent formatting, a report tab, metadata and relevant detail tabs. Use no macros or external references. Set private no-store headers. Round-trip both formats and verify scope, totals, punctuation, Unicode, dates and malicious-looking text.

Schedule private, encrypted snapshots of the actual hosted database. Proposed default is nightly with 30 daily copies, pending storage selection. Use a consistent SQLite online backup for local WAL files and a supported consistent snapshot mechanism for hosted Turso. Monitor failures, test restore in isolation and verify migrations, integrity, counts, financial totals and local rules before resuming. A report export cannot restore the ledger.

## 8. Verification

Use Vitest for pure calculations and transition tables, temporary file-backed libSQL for rollback/replay/concurrency, cross-format parity checks and an external-network denial test, and Playwright for product §7. Include an isolated hosted parity run and restore drill. The [implementation plan](PMCC%20Desk%20Progressive%20Implementation%20Plan.md) maps each test to its delivery stage. No real brokerage credentials, live mutations or private exports in CI. Run the standalone build with external egress disabled. Bundle fonts and assets locally and verify each page loads without third-party requests.
