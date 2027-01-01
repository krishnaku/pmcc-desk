"use client";

import { useRouter } from "next/navigation";
import type { PortfolioSummary } from "@/domain/accounts";
import { accountDashboardPath } from "@/app/account-paths";

export function PortfolioSelector({
  accountId,
  portfolios,
  portfolioId,
}: {
  accountId: string;
  portfolios: PortfolioSummary[];
  portfolioId?: string;
}) {
  const router = useRouter();
  return (
    <label className="grid w-full gap-1.5 text-sm text-slate-200 sm:w-56">
      Portfolio
      <select
        aria-controls="dashboard-views"
        className="w-full rounded-md border border-slate-700 bg-[#0b0d11] px-3 py-2"
        value={portfolioId ?? ""}
        onChange={(event) => router.push(accountDashboardPath(accountId, event.target.value), { scroll: false })}
      >
        <option value="">All portfolios</option>
        {portfolios.map((portfolio) => <option key={portfolio.id} value={portfolio.id}>{portfolio.name}</option>)}
      </select>
    </label>
  );
}
