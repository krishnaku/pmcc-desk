import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { expect, test } from "vitest";
import { connectDatabase } from "../src/infrastructure/db/client";
import { brokerAccounts, portfolios } from "../src/infrastructure/db/schema";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("a file-backed database migrates twice and enforces account-scoped portfolios", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pmcc-sqlite-"));
  const url = `file:${join(directory, "test desk.db")}`;
  try {
    let accountA: typeof brokerAccounts.$inferSelect;
    let accountB: typeof brokerAccounts.$inferSelect;
    let corePortfolio: typeof portfolios.$inferSelect;
    const first = await connectDatabase({ url });
    try {
      await migrate(first.db, { migrationsFolder: "drizzle" });
      [accountA, accountB] = await first.db.insert(brokerAccounts).values([
        { ownerId: "owner", nickname: "Account A" },
        { ownerId: "owner", nickname: "Account B" },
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
      await second.db.update(brokerAccounts).set({ nickname: "Renamed" })
        .where(eq(brokerAccounts.id, accountA.id));
      expect(await second.db.query.brokerAccounts.findFirst({
        where: eq(brokerAccounts.publicId, accountA.publicId),
      })).toMatchObject({ id: accountA.id, nickname: "Renamed" });
      expect(await second.db.select().from(portfolios)).toEqual([corePortfolio]);
      await second.db.insert(portfolios).values({ accountId: accountB.id, name: "Core" });
      await expect(
        second.db.insert(brokerAccounts)
          .values({ publicId: accountA.publicId, ownerId: "owner", nickname: "Duplicate UUID" }),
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
