import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const brokerAccounts = sqliteTable(
  "broker_accounts",
  {
    id: integer("id").primaryKey(),
    publicId: text("public_id").notNull().unique().$defaultFn(randomUUID),
    ownerId: text("owner_id").notNull(),
    accountName: text("account_name").notNull(),
    brokerageLabel: text("brokerage_label"),
    maskedReference: text("masked_reference"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (account) => [index("broker_accounts_owner_idx").on(account.ownerId)],
);

// Each portfolio belongs to one brokerage account and can be selected during import.
export const portfolios = sqliteTable(
  "portfolios",
  {
    id: integer("id").primaryKey(),
    publicId: text("public_id").notNull().unique().$defaultFn(randomUUID),
    accountId: integer("account_id")
      .notNull()
      .references(() => brokerAccounts.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (portfolio) => [unique("portfolios_account_name_unique").on(portfolio.accountId, portfolio.name)],
);
