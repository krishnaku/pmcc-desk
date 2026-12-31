---
implementer:
  model: gpt-6.2-sol
  reasoning_effort: high
reviewer:
  model: gpt-6.3-astra
  reasoning_effort: high
---

# 1.0 · Create and switch brokerage accounts

**Goal** — Set up an account in PMCC Desk and switch between accounts at the same brokerage. Each new account starts with one portfolio named **Default**.

**Start with** an empty local database after migrations. Skip demo data. No broker login, account number or financial values are needed.

## Try it in the browser

| Action | What you should see |
| --- | --- |
| Open **Add brokerage account**, then cancel. | The account list stays empty. |
| Choose Tastytrade. | A suggested nickname, the Default portfolio and the Tastytrade CSV format appear. |
| Confirm the account. | The new account is selected. |
| Choose **Add another account**. Use Tastytrade again and enter a different nickname. | Both accounts appear in the picker, each with its own Default portfolio. |
| Switch accounts, then refresh. | Each account still appears exactly once. |

**Scope** — This file defines the entire scope of the task. Implement only what it specifies.

## Implementation

### Account form

- Show the brokerage and nickname in the picker. Keep the selected account’s public UUID available to the app.
- Offer Tastytrade, Schwab and Other. Show native history for Tastytrade and neutral CSV for Schwab, Other and existing unlabeled accounts. This label is informational.
- Suggest a distinct nickname and let the owner change it.
- Save only on confirmation. Disable repeat submissions while saving. On failure, explain how to retry.
- Cancel keeps the previous selection. Loading, refreshing and switching never create records.

### Account API

Reuse the Stage 0 Drizzle tables in `src/infrastructure/db/schema.ts` and the libSQL client. Resolve `local-owner` on the server. Keep integer keys internal and expose UUIDs. Follow technical design §5.

| Route | Contract |
| --- | --- |
| `GET /api/accounts` | List only this owner’s accounts. Return UUID, nickname, brokerage, expected format and each portfolio’s name and UUID. An empty list is valid. |
| `POST /api/accounts` | Accept JSON with `brokerage` and optional `nickname`. Reject unknown fields and invalid values. Generate a distinct nickname if omitted. |

Create the account and Default portfolio in one transaction. Return both records with their UUIDs. If either insert fails, roll back both.

### Checks before handoff

- [ ] Automate the browser steps in Playwright. Cover all format labels and the existing workbench smoke test.
- [ ] Use temporary databases and synthetic data. Verify separate portfolios, distinct generated names and stable UUIDs after reopening the database.
- [ ] Test invalid requests, attempted owner overrides and access across owners. Force portfolio creation to fail and verify zero new records.
- [ ] Rerun existing database checks. Preserve seeded accounts and portfolios.
- [ ] Document first-run setup, selection and example requests in README.
- [ ] Run `npm run review:check` and follow the independent review process in AGENTS.md. Report changed files, reproduction steps, results and skipped checks.

### Before coding

Read [AGENTS.md](../../AGENTS.md), [README](../../README.md), [plan §§1–2](../PMCC%20Desk%20Progressive%20Implementation%20Plan.md), [design §§2.1–2.2 and 5](../PMCC%20Desk%20Technical%20Design%20Document.md), [product §1](../PMCC%20Desk%20Complete%20Specification.md) and the installed Next.js forms and route handler guides. Preserve existing workspace changes.
