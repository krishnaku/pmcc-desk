---
implementer:
  model: gpt-6.2-sol
  reasoning_effort: high
reviewer:
  model: gpt-6.3-astra
  reasoning_effort: high
---

# 1.0 · Create accounts and open an account dashboard

**Goal** — Open the dashboard directly when there is one account. When there are several, choose one from a read-only table.

**Start with** a migrated local database without demo data. No broker login, account number or financial values are needed.

## Try it in the browser

| Action | What you should see |
| --- | --- |
| Visit home with no accounts. | **Brokerage accounts**, “No brokerage accounts yet.” and **Add account**. No table or dashboard. |
| Open **Add account**, then cancel. | The empty state returns. Nothing was saved. |
| Enter Main as the **Account name** at Tastytrade and confirm. | Main’s dashboard opens with **All portfolios**. The portfolio selector also offers **Default**. |
| Inspect the create request and response in the browser’s Network panel, then open `/api/accounts`. | The request, response and listed account use `accountName` with value `Main`. None contains `nickname`. |
| Visit home with just Main. | Go straight to Main’s dashboard. |
| Follow **All accounts** from the dashboard. | A one-row table with **Add account** above it. Refresh keeps this page open. |
| Add Condors at the same brokerage. | Condors’ dashboard opens. Visit home again to see both account rows and no dashboard. |
| Open Main from the table. | Main’s dashboard replaces the table. Browser Back returns to the list. |
| Open an account with several portfolios. | Choose one portfolio or **All portfolios**. Refresh preserves the account and scope. Switching accounts clears the prior portfolio. |

**Scope** — This file defines the entire scope of the task. Implement only what it specifies.

## Functional review

### Review 1 — Show accounts in a read-only table

Replace the saved-account dropdown with one row per account. Show a single add action in the empty state or above the table. Defer editing.

### Review 2 — Open the account instead of marking a row

Use **Account** as the first column. Replace the Selected badge and in-place selection from Review 1 with direct navigation. Show a single portfolio by name and multiple portfolios by count. Separate the account list from the dashboard.

### Review 3 — Complete the account name rename from Review 2

Review 2 changed the form label but left the old field in the API and database. Use `accountName` in JSON and TypeScript and `account_name` in `broker_accounts`. Verify the browser requests above and migrate a populated test database. The same accounts must open at their existing URLs with their original names and portfolios.

### Review 4 — Adopt the `@/` import convention

Use the owner’s `@/` imports for parent paths into `src/` and keep sibling imports relative. The account workflows and API contract stay the same. Run `npm run review:check` to verify import resolution in the app, Vitest, and Playwright. Run `npm run db:migrate` and `npm run db:seed` against a temporary database and verify the two demo accounts and three portfolios are created.

## Implementation

### Home and account list

Keep the app header. The only page content on the list is **Brokerage accounts**, the add action and the table or empty state. Remove the Campaign workbench introduction, dashboard cards and import controls from this page.

| Account | Brokerage | Portfolios | Expected CSV format |
| --- | --- | --- | --- |
| Main | Tastytrade | Default | Tastytrade transaction history CSV |
| Condors | Tastytrade | 3 portfolios | Tastytrade transaction history CSV |

- Put **Add account** below the empty message or at the right of the table heading. Both open the same creation form.
- Use a semantic, read-only table. Each account name is a keyboard-accessible link, even in a one-row table. No Selected badge, row selection, inline editing, edit or delete actions.
- Show **None** for zero portfolios, the actual name for one and **N portfolios** for two or more. Keep one row per account.
- Only the default home entry automatically opens a sole account. Give the explicit **All accounts** destination a distinct URL so it never redirects back to the dashboard.

### Account dashboard

- Show **All accounts**, the account name, brokerage and a labeled portfolio selector above the existing **Active Campaigns**, **Capital & Risk** and **Historical** sections. Keep these sections off the list and the account table off the dashboard.
- Default to **All portfolios** within this account. List only its portfolios. Apply the current account and portfolio scope to all three sections. Reuse the existing dashboard content. Leave campaign data, calculations and CSV controls to later tasks.
- Retain the account public UUID in the URL. Represent an individual portfolio by its public UUID. All portfolios has no individual portfolio ID. Preserve valid deep links, refresh and browser history.
- Verify account ownership and portfolio membership. Never show another account’s data. An unavailable account returns to the explicit list. An invalid portfolio resets to **All portfolios** for the valid account.

### Account form

- Offer Tastytrade, Schwab and Other. Show native history for Tastytrade and neutral CSV for Schwab, Other and existing unlabeled accounts. This label is informational.
- Label the suggested editable field **Account name**. Bind it to `accountName`. Show the initial **Default** portfolio.
- Save only on confirmation. Disable repeat submissions while saving. On failure explain how to retry. On success open the new account dashboard.
- Cancel returns to the unchanged list or empty state. Loading, refreshing and navigating never create records.

### Account API

Reuse the Stage 0 Drizzle tables in `src/infrastructure/db/schema.ts` and the libSQL client. Resolve `local-owner` on the server. Keep integer keys internal and expose UUIDs. Follow technical design §5.

| Route | Contract |
| --- | --- |
| `GET /api/accounts` | List only this owner’s accounts. Return UUID, `accountName`, brokerage, expected format and each portfolio’s name and UUID. An empty list is valid. |
| `POST /api/accounts` | Accept JSON with `brokerage` and optional `accountName`. Reject unknown fields, including `nickname`, and invalid values. Generate a distinct account name if omitted. |

Create the account and Default portfolio in one transaction. Return both records with their UUIDs and the saved `accountName` on the account. If either insert fails, roll back both.

### Checks before handoff

- [ ] Automate the walkthrough in Playwright, including keyboard navigation, Back and refresh. Prove the one-account shortcut still allows adding a second account.
- [ ] Verify table labels, add action placement, zero/one/many portfolio values and all format labels. Check that the list has no selection badge or dashboard and the dashboard has no account table.
- [ ] Use synthetic accounts with multiple portfolios. Verify scope changes, cross-account isolation, invalid URLs and resetting to All portfolios. Update the workbench smoke test for the new landing page and check all three dashboard sections after navigation.
- [ ] Use temporary databases and synthetic data. Verify separate portfolios, distinct generated names and stable UUIDs after reopening the database.
- [ ] Test explicit and generated `accountName` values in POST and GET. Verify neither response exposes `nickname` and a request using the old key fails without writing records.
- [ ] Test a fresh database and an upgrade from a populated Stage 0 database. Verify `broker_accounts.account_name` replaces `nickname` and preserves names, IDs, UUIDs, owners and portfolio links. Rerun migrations and reopen the database to confirm the same results.
- [ ] Test invalid requests, attempted owner overrides and access across owners. Force portfolio creation to fail and verify zero new records.
- [ ] Rerun existing database checks. Preserve seeded accounts and portfolios.
- [ ] Update README to describe home routing, All accounts, adding an account and portfolio scope. Preserve first-run setup and update the example requests to use `accountName`.
- [ ] Run `npm run review:check` and follow the independent review process in AGENTS.md. Report changed files, reproduction steps, results and skipped checks.

### Before coding

Read [AGENTS.md](../../AGENTS.md), [README](../../README.md), [plan §§1–2](../PMCC%20Desk%20Progressive%20Implementation%20Plan.md), [design §§2.1–2.2 and 5](../PMCC%20Desk%20Technical%20Design%20Document.md), [product §§1, 3 and 5.1](../PMCC%20Desk%20Complete%20Specification.md) and the installed Next.js forms and route handler guides. Preserve existing workspace changes.
