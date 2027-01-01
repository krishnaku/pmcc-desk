---
implementer:
  model: gpt-6.2-sol
  reasoning_effort: high
reviewer:
  model: gpt-6.3-astra
  reasoning_effort: high
---

# 1.2 · Upload and review transactions

**Goal** — Upload a Tastytrade or neutral CSV, inspect all fills for one order and reopen the saved preview without uploading again.

**Start with** a Tastytrade account from [Task 1.0](Task-1.0-setup-brokerage.md) and a synthetic CSV containing a multi-leg order. Document the sample path in README.

**Before starting** — Complete [Task 1.1](Task-1.1-record-task-history.md) so this task can be recorded from specification through closure. Record the actual specification start if known and mark any earlier missing observations.

## Try it in the browser

| Action | What you should see |
| --- | --- |
| Open the account dashboard. | The preview uses this account. Show its name, expected format and a single-file picker. |
| Choose the sample and preview it. | Each transaction appears in file order, with its original values, units and any warnings. |
| Open an order with several legs. | All its rows appear together, including partial fills. |
| Refresh or restart the app and reopen the preview. | The same rows and warnings appear without the file. |
| Try a neutral CSV on the Tastytrade account. | The app explains the mismatch. Choose neutral for this upload and retry. The next upload defaults to Tastytrade. |
| Switch accounts. | The previous preview disappears, even if a request finishes late. |

**Scope** — This file defines the entire scope of the task. Implement only what it specifies.

## Implementation

Use one TypeScript service for the browser API and CLI. Keep readers in `src/infrastructure/imports`, orchestration and typed interfaces in `src/application`, and storage in `src/infrastructure/db`. Keep brokerage rules in the adapter.

<details>
<summary><strong>1. Choose the reader and validate the file</strong></summary>

- Resolve `local-owner` on the server. Authorize the selected account and optional portfolio before parsing. Ignore filenames for identity. Reject caller-supplied ownership.
- Use the open dashboard’s account UUID. Send a portfolio UUID only for a specific portfolio. All portfolios stays within the current account. If no account is selected, direct the owner to account setup or selection. Uploads never create accounts or portfolios.
- Trim the brokerage label and compare case-insensitively. Use native history for Tastytrade and neutral for all others, including unlabeled accounts. Allow a one-time neutral choice.
- Accept one UTF-8 file. Set and document a size limit. Support quoted commas, escaped quotes, embedded newlines, CRLF, LF and a missing final newline.
- Match unique header names in any order against the selected reader version. See design §6.1 for neutral headers and §6.1.1 for the 21 native headers.
- Reject duplicate, ambiguous or unknown headers, invalid encoding and broken CSV framing before writing. For a layout mismatch return HTTP 400, `FORMAT_MISMATCH` and the expected format. Never silently switch readers.

</details>

<details>
<summary><strong>2. Map each transaction without changing amounts</strong></summary>

Keep one row per logical record, including duplicates. Number records from 1 after the header. Preserve ordered headers and decoded cells even if mapping fails. Use neutral field names, typed source details and explicit units. Store decimals as exact strings without rounding or floating-point conversion.

| Input | Mapping |
| --- | --- |
| Neutral | Apply §6.1 action rules. Preserve IDs, settlement and roll links, per-share price, nonnegative combined fees and signed cash. Empty optional fields become null. |
| Native actions | Map all four buy/sell open/close actions. Check Type, Sub Type and Action agree. Read underlying, option terms and quantity per record. |
| Native symbols | Preserve padded Symbol, Root Symbol and Description. Flag conflicting terms. Never extract amounts from prose. |
| Native dates | Keep the offset, normalize ±HHMM to ±HH:MM and store UTC. Interpret M/D/YY as 20YY for this layout. Check expiry against the symbol. Flag ambiguous or invalid dates. |
| Native amounts | Validate thousands separators. Copy Total to signed `net_cash`. Preserve Average Price, Value, Commissions, Fees and Currency separately with §6.1.1 units and names. |
| Pending conversion | Leave native `price` and `fees` null with pending conversion codes. Otherwise valid rows remain `parsed`. |
| Missing native fields | Leave `event_id`, `related_event_id` and `entry_spot` null. Never invent an execution ID or sequence. |

Continue after recoverable errors. Use `invalid` for missing or malformed required values and `unsupported` for unsupported activity, currencies, instruments or adjusted contracts. Include stable reason codes, field and record number where available.

</details>

<details>
<summary><strong>3. Save the preview and group order legs</strong></summary>

Extend `src/infrastructure/db/schema.ts`. Generate and review the Drizzle migration and metadata. Reuse the libSQL client. Preserve existing accounts and portfolios.

- Implement `imports` and `staged_rows` per design §2.3, including original-byte digest, masked label, versions, revision, expiry, provenance and diagnostics.
- Use integer internal keys and unique public UUIDs for batches and rows. Enforce portfolio membership with a composite foreign key. Record numbers are unique within an import.
- Save the entire batch in one transaction. Repeated uploads create separate previews. Deny expired reads and clean up expired batches with their rows. Document retention.
- Store native Order # or neutral `order_ref` as nullable text in its own column. Use a nonunique index on `(import_id, order_ref)`.

Group exact nonblank references within this preview in source order. Include singletons and flagged rows with readable references. Keep every row in the flat list. Time, symbol, action and leg count never split a group.

| References in file order | Expected membership |
| --- | --- |
| `0017`, `17`, `0017`, blank, `0017` | `0017` includes records 1, 3 and 5. `17` includes record 2. Record 4 stays ungrouped. |

</details>

<details>
<summary><strong>4. Connect the UI, API and CLI</strong></summary>

Implement the browser walkthrough above. Show errors with a retry action. Reload by stage UUID. Guard against stale responses after account changes.

| Route | Contract |
| --- | --- |
| `POST /api/imports/stage` | Multipart `file`, `account_id`, optional `portfolio_id` and optional `format=neutral`. Reject extra files, JSON, financial overrides and unknown fields. |
| `GET /api/imports/{id}` | Retrieve the stored preview under the current owner. Deny unauthorized or expired reads. |

Both routes use the same uncached read query, public UUIDs and design §5 envelopes and errors. Return the following data without financial totals.

- **Preview** — UUID, revision, scope, masked source, format, counts by status and ordered rows.
- **Row** — UUID, record number, order reference, original cells, staged payload, units, status and diagnostics.
- **Groups** — `order_groups: [{order_ref, row_ids}]` using row UUIDs.

Support `npm run csv:preview -- tests/fixtures/trades.csv` with the first demo account in a migrated, seeded scratch database for this synthetic example only. Allow explicit account and optional portfolio UUIDs and `--format neutral`. Require an explicit target for private files.

Print only redacted counts, reason codes and the preview UUID. Exit nonzero on file or service failure. Never log cells, financial values, order numbers, account identifiers or private paths.

</details>

## Checks before handoff

- [ ] Automate the browser walkthrough in Playwright. Rerun account setup, selection and workbench smoke tests.
- [ ] Run the integration checks below using synthetic data. Keep private files out of CI.
- [ ] Document setup, migration, example requests, CLI, formats, limitations and scratch database usage in README. Update the lockfile for dependency changes.
- [ ] Run the CLI example and `npm run review:check`. Follow the independent review process in AGENTS.md.
- [ ] Report changed files, migration steps, how to reproduce, results, skipped checks and format limitations. Separate synthetic coverage from private validation.

<details>
<summary><strong>Integration checks and private sample counts</strong></summary>

Exercise real routes and the shared service against a temporary file-backed database. Check stored state after failures.

| Test | Expected result |
| --- | --- |
| First upload | Create a Tastytrade account via the Stage 1.0 API without a seed. Use its UUIDs to stage and reload a native file. Repeating creates a new batch only. Missing scope fails before parsing. |
| Migration | Run twice. Existing accounts survive. Reopen without the CSV. GET reproduces POST including UUIDs, order, units, diagnostics and groups. |
| Format | Verify defaults across portfolios. Mismatch writes nothing. A neutral override lasts one upload. Schwab and unlabeled accounts reject native files. |
| Reader comparison | Compare direct fields and check pending versus supplied amounts. Cover both offsets, four actions, multiple tickers, quoted thousands, sub-cent fees, padded symbols, fractional strikes, quantities above one and missing optional values. |
| Orders | For both readers interleave four legs, a later partial fill, a flagged leg and unrelated records. Check exact UUID membership, singletons, leading zeros, blanks, identical rows and isolation across batches and accounts. |
| Errors | Keep recoverable rows with cells and reasons. Reject bad files, unauthorized targets, mismatched portfolios, JSON and overrides without writes. Force failure after a row insert and verify rollback. |
| Lifecycle | Deny other owners. Cleanup removes only expired previews and their rows. No ledger effects. |

**Private XLE check** — If available, use the unchanged export with a synthetic Tastytrade account in a dedicated local scratch database. Keep it in its original location or ignored private storage. Never include it in tests, CI, logs, screenshots or version control.

After restart, compare source strings privately. Expect one batch, 15 rows of 21 cells, 11 order references including four pairs, five sub-cent fees, both offsets and all four actions. Expect zero rejected trades and pending price and fee conversions. Report aggregate results only. Mark this check skipped if unavailable. A mixed-symbol private file is optional.

</details>

### Before coding

Read all sections above, [AGENTS.md](../../AGENTS.md), [README](../../README.md), [plan §§1–2](../PMCC%20Desk%20Progressive%20Implementation%20Plan.md), [design §§2.1–2.4, 5 and 6.1–6.1.1](../PMCC%20Desk%20Technical%20Design%20Document.md), [product §§4.6 and 5](../PMCC%20Desk%20Complete%20Specification.md) and the installed Next.js route handler guide. Preserve existing workspace changes.
