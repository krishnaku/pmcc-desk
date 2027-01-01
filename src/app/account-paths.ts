export const ACCOUNT_LIST_PATH = "/accounts";

export function accountDashboardPath(accountId: string, portfolioId?: string) {
  const path = ACCOUNT_LIST_PATH + "/" + encodeURIComponent(accountId);
  return portfolioId ? path + "?portfolio=" + encodeURIComponent(portfolioId) : path;
}
