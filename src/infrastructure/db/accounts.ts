import { and, eq } from "drizzle-orm";
import {
  DEFAULT_PORTFOLIO,
  expectedTransactionFormat,
  suggestAccountName,
  type AccountSummary,
  type CreateAccountInput,
} from "@/domain/accounts";
import { connectDatabase } from "./client";
import { brokerAccounts, portfolios } from "./schema";

type Database = Awaited<ReturnType<typeof connectDatabase>>["db"];

const LOCAL_OWNER_ID = "local-owner";

export async function withLocalAccountDatabase<T>(
  query: (db: Database, ownerId: string) => Promise<T>,
): Promise<T> {
  const { client, db } = await connectDatabase();
  try {
    return await query(db, LOCAL_OWNER_ID);
  } finally {
    client.close();
  }
}

export function listAccounts(db: Database, ownerId: string) {
  return queryAccounts(db, ownerId);
}

export async function getAccount(db: Database, ownerId: string, accountId: string) {
  const [account] = await queryAccounts(db, ownerId, accountId);
  return account;
}

async function queryAccounts(db: Database, ownerId: string, accountId?: string): Promise<AccountSummary[]> {
  const rows = await db.select({
    account: {
      id: brokerAccounts.publicId,
      accountName: brokerAccounts.accountName,
      brokerage: brokerAccounts.brokerageLabel,
    },
    portfolio: { id: portfolios.publicId, name: portfolios.name },
  })
    .from(brokerAccounts)
    .leftJoin(portfolios, eq(brokerAccounts.id, portfolios.accountId))
    .where(and(
      eq(brokerAccounts.ownerId, ownerId),
      accountId === undefined ? undefined : eq(brokerAccounts.publicId, accountId),
    ))
    .orderBy(brokerAccounts.id, portfolios.id);

  const byId = new Map<string, AccountSummary>();
  for (const { account, portfolio } of rows) {
    let summary = byId.get(account.id);
    if (!summary) {
      summary = { ...account, expectedFormat: expectedTransactionFormat(account.brokerage), portfolios: [] };
      byId.set(account.id, summary);
    }
    if (portfolio) summary.portfolios.push(portfolio);
  }

  return [...byId.values()];
}

// The local driver waits synchronously for a write lock. Let an in-flight
// transaction finish on this event loop before asking for another lock.
let pendingWrite: Promise<unknown> = Promise.resolve();

export function createAccount(
  db: Database,
  ownerId: string,
  { brokerage, accountName }: CreateAccountInput,
): Promise<AccountSummary> {
  const save = pendingWrite.then(() => db.transaction(async (tx) => {
    if (accountName === undefined) {
      const accounts = await tx.select({ accountName: brokerAccounts.accountName })
        .from(brokerAccounts)
        .where(eq(brokerAccounts.ownerId, ownerId));
      accountName = suggestAccountName(brokerage, accounts.map((account) => account.accountName));
    }

    const [account] = await tx.insert(brokerAccounts)
      .values({ ownerId, brokerageLabel: brokerage, accountName })
      .returning({ internalId: brokerAccounts.id, id: brokerAccounts.publicId });

    const [portfolio] = await tx.insert(portfolios)
      .values({ accountId: account.internalId, name: DEFAULT_PORTFOLIO })
      .returning({ id: portfolios.publicId, name: portfolios.name });

    if (!portfolio) throw new Error("Default portfolio was not created.");

    return {
      id: account.id,
      accountName,
      brokerage,
      expectedFormat: expectedTransactionFormat(brokerage),
      portfolios: [portfolio],
    };
  }));
  pendingWrite = save.catch(() => undefined);
  return save;
}
