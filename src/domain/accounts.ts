export const BROKERAGES = ["Tastytrade", "Schwab", "Other"] as const;
export type Brokerage = (typeof BROKERAGES)[number];

export const DEFAULT_PORTFOLIO = "Default";
export const MAX_ACCOUNT_NAME_LENGTH = 100;

export const TRANSACTION_FORMAT_LABELS = {
  tastytrade: "Tastytrade transaction history CSV",
  neutral: "Neutral CSV",
} as const;
type TransactionFormat = keyof typeof TRANSACTION_FORMAT_LABELS;

export type PortfolioSummary = { id: string; name: string };

export type AccountSummary = {
  id: string;
  accountName: string;
  brokerage: string | null;
  expectedFormat: TransactionFormat;
  portfolios: PortfolioSummary[];
};

export type CreateAccountInput = { brokerage: Brokerage; accountName?: string };

export type AccountResponse<Data> =
  | { ok: true; data: Data }
  | { ok: false; error: { code: string; message: string; issues: { field: string; message: string }[] } };

export function isBrokerage(value: unknown): value is Brokerage {
  return BROKERAGES.some((brokerage) => brokerage === value);
}

export function expectedTransactionFormat(brokerage: string | null): TransactionFormat {
  return brokerage?.trim().toLowerCase() === "tastytrade" ? "tastytrade" : "neutral";
}

export function suggestAccountName(brokerage: Brokerage, accountNames: string[]): string {
  const usedNames = new Set(accountNames.map((accountName) => accountName.trim().toLowerCase()));
  let suggestion: string = brokerage;
  let suffix = 2;
  while (usedNames.has(suggestion.toLowerCase())) {
    suggestion = [brokerage, suffix].join(" ");
    suffix += 1;
  }
  return suggestion;
}
