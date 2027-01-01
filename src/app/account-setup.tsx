"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import {
  BROKERAGES,
  DEFAULT_PORTFOLIO,
  MAX_ACCOUNT_NAME_LENGTH,
  TRANSACTION_FORMAT_LABELS,
  expectedTransactionFormat,
  isBrokerage,
  suggestAccountName,
  type AccountResponse,
  type AccountSummary,
  type Brokerage,
} from "@/domain/accounts";
import { accountDashboardPath } from "./account-paths";

const controlClass = "min-w-0 w-full rounded-md border border-slate-700 bg-[#0b0d11] px-3 py-2 text-sm";
const secondaryButton = "rounded-md border border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-800";
const tableCell = "px-3 py-2.5 align-top wrap-anywhere";

export function AccountSetup({ accounts }: { accounts: AccountSummary[] | null }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [retrying, startRetry] = useTransition();
  const hasAccounts = accounts !== null && accounts.length > 0;
  const addButton = !adding && (
    <button type="button" className={secondaryButton} onClick={() => setAdding(true)}>Add account</button>
  );

  return (
    <section aria-labelledby="brokerage-accounts" className="rounded-xl border border-slate-800 bg-[#13161c] p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <h1 id="brokerage-accounts" className="text-lg font-semibold">Brokerage accounts</h1>
        {hasAccounts && addButton}
      </div>
      {accounts === null ? (
        <div className="mt-3 space-y-3">
          <p role="alert" className="text-sm text-rose-300">Could not load brokerage accounts. Try again.</p>
          <button
            type="button"
            className={secondaryButton}
            disabled={retrying}
            onClick={() => startRetry(() => router.refresh())}
          >
            {retrying ? "Loading accounts…" : "Retry loading accounts"}
          </button>
        </div>
      ) : (
        <>
          {!hasAccounts ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-slate-400">No brokerage accounts yet.</p>
              {addButton}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-md border border-slate-800">
              <table aria-labelledby="brokerage-accounts" className="w-full min-w-[32rem] text-left text-sm">
                <thead className="bg-slate-900/60 text-slate-300">
                  <tr>
                    <th scope="col" className={tableCell}>Account</th>
                    <th scope="col" className={tableCell}>Brokerage</th>
                    <th scope="col" className={tableCell}>Portfolios</th>
                    <th scope="col" className={tableCell}>Expected CSV format</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id} className="border-t border-slate-800">
                      <th scope="row" className={tableCell + " font-medium"}>
                        <Link
                          href={accountDashboardPath(account.id)}
                          className="text-emerald-300 underline underline-offset-4 hover:text-emerald-200"
                        >
                          {account.accountName}
                        </Link>
                      </th>
                      <td className={tableCell}>{account.brokerage || "Unlabeled brokerage"}</td>
                      <td className={tableCell}>{portfolioLabel(account.portfolios)}</td>
                      <td className={tableCell}>{TRANSACTION_FORMAT_LABELS[account.expectedFormat]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {adding && (
            <AccountForm
              accounts={accounts}
              onCancel={() => setAdding(false)}
              onCreate={(account) => {
                setAdding(false);
                router.replace(accountDashboardPath(account.id));
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

function portfolioLabel(portfolios: AccountSummary["portfolios"]) {
  if (portfolios.length > 1) return portfolios.length + " portfolios";
  return portfolios[0]?.name ?? "None";
}

function AccountForm({
  accounts,
  onCancel,
  onCreate,
}: {
  accounts: AccountSummary[];
  onCancel: () => void;
  onCreate: (account: AccountSummary) => void;
}) {
  const [brokerage, setBrokerage] = useState<Brokerage | "">("");
  const [accountName, setAccountName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const suggested = brokerage ? suggestAccountName(brokerage, accounts.map((account) => account.accountName)) : "";

  async function confirmAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!brokerage || submitting.current) return;

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brokerage, accountName: accountName?.trim() || undefined }),
      });
      const result: AccountResponse<AccountSummary> = await response.json();
      if (result.ok) onCreate(result.data);
      else setError(result.error.message);
    } catch {
      setError("Could not confirm the save. Refresh to check the account list before trying again.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form aria-labelledby="add-brokerage-account" className="mt-5 border-t border-slate-800 pt-5" onSubmit={confirmAccount}>
      <h3 id="add-brokerage-account" className="font-medium">Add brokerage account</h3>
      <fieldset disabled={saving} className="mt-4 min-w-0 space-y-4">
        <div className="grid gap-4 sm:max-w-2xl sm:grid-cols-2">
          <label className="grid content-start gap-1.5 text-sm text-slate-200">
            Brokerage
            <select
              autoFocus
              required
              className={controlClass}
              value={brokerage}
              onChange={(event) => {
                const value = event.target.value;
                setBrokerage(isBrokerage(value) ? value : "");
                setError("");
              }}
            >
              <option value="">Choose a brokerage</option>
              {BROKERAGES.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          {brokerage && (
            <label className="grid content-start gap-1.5 text-sm text-slate-200">
              Account name
              <input
                name="accountName"
                className={controlClass}
                maxLength={MAX_ACCOUNT_NAME_LENGTH}
                placeholder={suggested}
                value={accountName ?? suggested}
                onChange={(event) => setAccountName(event.target.value)}
              />
            </label>
          )}
        </div>
        {brokerage && (
          <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-slate-400">Starting portfolio</dt>
              <dd className="mt-0.5">{DEFAULT_PORTFOLIO}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Expected CSV format</dt>
              <dd className="mt-0.5">{TRANSACTION_FORMAT_LABELS[expectedTransactionFormat(brokerage)]}</dd>
            </div>
          </dl>
        )}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={!brokerage || saving}
            className="rounded-md bg-emerald-300 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-200 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Confirm account"}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}
