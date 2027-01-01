import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, withLocalAccountDatabase } from "@/infrastructure/db/accounts";
import { ACCOUNT_LIST_PATH, accountDashboardPath } from "@/app/account-paths";
import { PortfolioSelector } from "./portfolio-selector";

const views = [
  ["Active Campaigns", "Review coverage, short-call buybacks, and diagonal exit targets."],
  ["Capital & Risk", "See how capital and net theta are distributed across open campaigns."],
  ["Historical", "Review closed campaigns and their realized returns."],
];

export default async function AccountDashboard({ params, searchParams }: PageProps<"/accounts/[accountId]">) {
  const [{ accountId }, { portfolio: portfolioId }] = await Promise.all([params, searchParams]);
  const account = await withLocalAccountDatabase((db, ownerId) => getAccount(db, ownerId, accountId))
    .catch(() => null);
  if (!account) redirect(ACCOUNT_LIST_PATH);

  const portfolio = account.portfolios.find(({ id }) => id === portfolioId);
  if (portfolioId !== undefined && !portfolio) redirect(accountDashboardPath(account.id));

  const scopeName = portfolio?.name ?? "All portfolios";

  return (
    <>
      <Link href={ACCOUNT_LIST_PATH} className="text-sm text-emerald-300 underline underline-offset-4">
        All accounts
      </Link>
      <section className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-800 bg-[#13161c] p-6 sm:p-7">
        <div className="min-w-0">
          <h1 className="wrap-anywhere text-2xl font-semibold tracking-tight">{account.accountName}</h1>
          <p className="mt-1 text-sm text-slate-400">{account.brokerage || "Unlabeled brokerage"}</p>
        </div>
        <PortfolioSelector accountId={account.id} portfolios={account.portfolios} portfolioId={portfolio?.id} />
      </section>
      <section id="dashboard-views" aria-label={account.accountName + " dashboard · " + scopeName} className="mt-5 grid gap-4 sm:grid-cols-3">
        {views.map(([name, description]) => (
          <section key={name} className="rounded-xl border border-slate-800 bg-[#13161c] p-5">
            <h2 className="font-medium text-emerald-300">{name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
          </section>
        ))}
      </section>
    </>
  );
}
