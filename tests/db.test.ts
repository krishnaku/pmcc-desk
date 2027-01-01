import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Row } from "@libsql/client";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { expect, test } from "vitest";
import { getAccount } from "@/infrastructure/db/accounts";
import { connectDatabase } from "@/infrastructure/db/client";
import { brokerAccounts, portfolios } from "@/infrastructure/db/schema";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function expectAccountNameColumn(client: Awaited<ReturnType<typeof connectDatabase>>["client"]) {
  const columns = (await client.execute("PRAGMA table_info(broker_accounts)")).rows;
  expect(columns).toContainEqual(expect.objectContaining({ name: "account_name", notnull: 1 }));
  expect(columns.map(({ name }) => name)).not.toContain("nickname");
}

test("a fresh file-backed database migrates twice and enforces account-scoped portfolios", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pmcc-sqlite-"));
  const url = `file:${join(directory, "test desk.db")}`;
  try {
    let accountA: typeof brokerAccounts.$inferSelect;
    let accountB: typeof brokerAccounts.$inferSelect;
    let corePortfolio: typeof portfolios.$inferSelect;
    const first = await connectDatabase({ url });
    try {
      await migrate(first.db, { migrationsFolder: "drizzle" });
      await expectAccountNameColumn(first.client);
      [accountA, accountB] = await first.db.insert(brokerAccounts).values([
        { ownerId: "owner", accountName: "Account A" },
        { ownerId: "owner", accountName: "Account B" },
      ]).returning();
      [corePortfolio] = await first.db.insert(portfolios)
        .values({ accountId: accountA.id, name: "Core" }).returning();
      for (const entity of [accountA, accountB, corePortfolio]) {
        expect(Number.isInteger(entity.id)).toBe(true);
        expect(entity.publicId).toMatch(uuidV4);
      }
    } finally {
      first.client.close();
    }

    const second = await connectDatabase({ url });
    try {
      await migrate(second.db, { migrationsFolder: "drizzle" });
      const migrations = await second.client.execute("SELECT id FROM __drizzle_migrations");
      expect(migrations.rows).toHaveLength(readMigrationFiles({ migrationsFolder: "drizzle" }).length);
      await second.db.update(brokerAccounts).set({ accountName: "Renamed" })
        .where(eq(brokerAccounts.id, accountA.id));
      expect(await second.db.query.brokerAccounts.findFirst({
        where: eq(brokerAccounts.publicId, accountA.publicId),
      })).toMatchObject({ id: accountA.id, accountName: "Renamed" });
      expect(await second.db.select().from(portfolios)).toEqual([corePortfolio]);
      await second.db.insert(portfolios).values({ accountId: accountB.id, name: "Core" });
      await expect(
        second.db.insert(brokerAccounts)
          .values({ publicId: accountA.publicId, ownerId: "owner", accountName: "Duplicate UUID" }),
      ).rejects.toThrow();
      await expect(
        second.db.insert(portfolios).values({ accountId: accountA.id, name: "Core" }),
      ).rejects.toThrow();
      await expect(
        second.db.insert(portfolios)
          .values({ publicId: corePortfolio.publicId, accountId: accountB.id, name: "Duplicate UUID" }),
      ).rejects.toThrow();
      await expect(
        second.db.insert(portfolios).values({ accountId: -1, name: "Orphan" }),
      ).rejects.toThrow();
    } finally {
      second.client.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("upgrade populated Stage 0 accounts and reopen with stable IDs and portfolio links", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pmcc-stage-0-"));
  const url = "file:" + join(directory, "upgrade.db");
  const migrationsFolder = "drizzle";
  const stage0Migrations = join(directory, "stage-0");
  const accountId = "c46908b5-12c5-4999-a692-57bc230ab0c7";
  const coreId = "adc8e2a3-0310-43c5-919a-6ee718a5b20e";
  const growthId = "cd8bae5c-53dd-4bdf-8c5f-5a6aeb0f8619";

  try {
    await mkdir(join(stage0Migrations, "meta"), { recursive: true });
    const journal = JSON.parse(await readFile(join(migrationsFolder, "meta", "_journal.json"), "utf8"));
    const [stage0] = journal.entries;
    await copyFile(join(migrationsFolder, stage0.tag + ".sql"), join(stage0Migrations, stage0.tag + ".sql"));
    await writeFile(
      join(stage0Migrations, "meta", "_journal.json"),
      JSON.stringify({ ...journal, entries: [stage0] }),
    );

    let originalAccounts: Row[];
    let originalPortfolios: Row[];
    const legacy = await connectDatabase({ url });
    try {
      await migrate(legacy.db, { migrationsFolder: stage0Migrations });
      await legacy.client.batch([
        {
          sql: `INSERT INTO broker_accounts
            (id, public_id, owner_id, nickname, brokerage_label, masked_reference, created_at)
            VALUES (15, ?, 'local-owner', 'Main before upgrade', 'Tastytrade', '••15', '2026-12-31'),
                   (51, 'a7526fbb-9ac9-4030-8873-7064a9422fe6', 'other-owner', 'Account for another owner',
                    NULL, NULL, '2026-12-30')`,
          args: [accountId],
        },
        {
          sql: `INSERT INTO portfolios (id, public_id, account_id, name, created_at)
            VALUES (10, ?, 15, 'Core', '2026-12-31'),
                   (20, ?, 15, 'Growth', '2026-12-31'),
                   (30, '8529424b-940b-431c-8a83-ac1b1625d503', 51, 'Income', '2026-12-30')`,
          args: [coreId, growthId],
        },
      ]);
      originalAccounts = (await legacy.client.execute(`SELECT id, public_id, owner_id, nickname AS account_name,
        brokerage_label, masked_reference, created_at FROM broker_accounts ORDER BY id`)).rows;
      originalPortfolios = (await legacy.client.execute("SELECT * FROM portfolios ORDER BY id")).rows;
    } finally {
      legacy.client.close();
    }

    for (const step of ["upgrade", "reopen and rerun migrations"]) {
      const upgraded = await connectDatabase({ url });
      try {
        await migrate(upgraded.db, { migrationsFolder });
        await expectAccountNameColumn(upgraded.client);
        expect((await upgraded.client.execute("SELECT * FROM broker_accounts ORDER BY id")).rows, step)
          .toEqual(originalAccounts);
        expect((await upgraded.client.execute("SELECT * FROM portfolios ORDER BY id")).rows, step)
          .toEqual(originalPortfolios);
        expect((await upgraded.client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
        expect((await upgraded.client.execute("SELECT id FROM __drizzle_migrations")).rows)
          .toHaveLength(readMigrationFiles({ migrationsFolder }).length);

        expect(await getAccount(upgraded.db, "local-owner", accountId)).toEqual({
          id: accountId,
          accountName: "Main before upgrade",
          brokerage: "Tastytrade",
          expectedFormat: "tastytrade",
          portfolios: [{ id: coreId, name: "Core" }, { id: growthId, name: "Growth" }],
        });
        expect(await getAccount(upgraded.db, "other-owner", accountId)).toBeUndefined();
      } finally {
        upgraded.client.close();
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
