import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/accounts/route";
import { connectDatabase } from "@/infrastructure/db/client";
import { brokerAccounts, portfolios } from "@/infrastructure/db/schema";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const endpoint = "http://localhost/api/accounts";
let directory: string;
let url: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "pmcc-accounts-"));
  url = "file:" + join(directory, "accounts.db");
  vi.stubEnv("DB_URL", url);

  const connection = await connectDatabase({ url });
  try {
    await migrate(connection.db, { migrationsFolder: "drizzle" });
  } finally {
    connection.client.close();
  }
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

function post(body: unknown) {
  return POST(new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  }));
}

test("create separate portfolios and reopen accounts with stable public UUIDs", async () => {
  const empty = await GET();
  expect(empty.status).toBe(200);
  expect(empty.headers.get("Cache-Control")).toBe("no-store");
  expect(await empty.json()).toEqual({ ok: true, data: [] });

  const first = await post({ brokerage: "Tastytrade" });
  const second = await post({ brokerage: "Tastytrade" });
  const third = await post({ brokerage: "Other", accountName: "  Retirement  " });
  expect([first.status, second.status, third.status]).toEqual([201, 201, 201]);

  const { data: firstAccount } = await first.json();
  const { data: secondAccount } = await second.json();
  const { data: thirdAccount } = await third.json();
  expect(firstAccount).toEqual({
    id: expect.stringMatching(uuidV4),
    accountName: "Tastytrade",
    brokerage: "Tastytrade",
    expectedFormat: "tastytrade",
    portfolios: [{ id: expect.stringMatching(uuidV4), name: "Default" }],
  });
  expect(secondAccount).toEqual({
    ...firstAccount,
    id: expect.stringMatching(uuidV4),
    accountName: "Tastytrade 2",
    portfolios: [{ id: expect.stringMatching(uuidV4), name: "Default" }],
  });
  expect(thirdAccount).toEqual({
    id: expect.stringMatching(uuidV4),
    accountName: "Retirement",
    brokerage: "Other",
    expectedFormat: "neutral",
    portfolios: [{ id: expect.stringMatching(uuidV4), name: "Default" }],
  });
  expect(new Set([firstAccount.id, secondAccount.id, thirdAccount.id]).size).toBe(3);
  expect(new Set([firstAccount, secondAccount, thirdAccount].map((account) => account.portfolios[0].id)).size).toBe(3);

  // Every request opens its own connection and closes it before returning.
  const reopened = await GET();
  expect(await reopened.json()).toEqual({ ok: true, data: [firstAccount, secondAccount, thirdAccount] });
});

test("simultaneous requests generate distinct account names", async () => {
  const responses = await Promise.all([
    post({ brokerage: "Schwab" }),
    post({ brokerage: "Schwab" }),
  ]);
  expect(responses.map((response) => response.status)).toEqual([201, 201]);
  const data = await Promise.all(responses.map(async (response) => (await response.json()).data));
  expect(data.map((account) => account.accountName).sort()).toEqual(["Schwab", "Schwab 2"]);
  expect(data.every((account) => account.expectedFormat === "neutral")).toBe(true);
}, 15_000);

test("reject invalid bodies, fields and owner overrides without creating records", async () => {
  const malformed = await POST(new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  }));
  const nonJson = await POST(new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ brokerage: "Other" }),
  }));
  const invalid = [
    [null, "body"],
    [[], "body"],
    [{}, "brokerage"],
    [{ brokerage: null }, "brokerage"],
    [{ brokerage: "tastytrade" }, "brokerage"],
    [{ brokerage: "Other", accountName: "   " }, "accountName"],
    [{ brokerage: "Other", accountName: 5 }, "accountName"],
    [{ brokerage: "Other", accountName: null }, "accountName"],
    [{ brokerage: "Other", accountName: "a".repeat(101) }, "accountName"],
    [{ brokerage: "Other", nickname: "Old field" }, "nickname"],
    [{ brokerage: "Other", accountName: "New field", nickname: "Old field" }, "nickname"],
    [{ brokerage: "Schwab", ownerId: "other-owner" }, "ownerId"],
    [{ brokerage: "Schwab", owner_id: "other-owner" }, "owner_id"],
    [{ brokerage: "Schwab", portfolio: "Override" }, "portfolio"],
    [{ brokerage: "Schwab", accountNumber: "12345" }, "accountNumber"],
  ] as const;
  for (const response of [malformed, nonJson]) {
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } });
  }
  for (const [input, field] of invalid) {
    const response = await post(input);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "INVALID_REQUEST", issues: [{ field }] },
    });
  }
  expect(await (await GET()).json()).toEqual({ ok: true, data: [] });

  const connection = await connectDatabase({ url });
  try {
    expect(await connection.db.select().from(brokerAccounts)).toEqual([]);
    expect(await connection.db.select().from(portfolios)).toEqual([]);
  } finally {
    connection.client.close();
  }
});

test("isolate owners and preserve seeded accounts, their portfolios and unlabeled format", async () => {
  execFileSync(process.execPath, ["--import", "tsx", "scripts/seed.ts"], { env: { ...process.env, DB_URL: url } });
  const original = await (await GET()).json();
  expect(original).toEqual({
    ok: true,
    data: [
      {
        id: "9c228939-7fd9-42bb-b6f6-018a2f2e59e7",
        accountName: "Demo account A",
        brokerage: null,
        expectedFormat: "neutral",
        portfolios: [
          { id: expect.stringMatching(uuidV4), name: "Core Sectors" },
          { id: expect.stringMatching(uuidV4), name: "Growth" },
        ],
      },
      {
        id: "3104e1cb-ef40-4f9e-98b4-7664f5a9f8a0",
        accountName: "Demo account B",
        brokerage: null,
        expectedFormat: "neutral",
        portfolios: [{ id: expect.stringMatching(uuidV4), name: "Long Term" }],
      },
    ],
  });

  const connection = await connectDatabase({ url });
  try {
    const [foreign] = await connection.db.insert(brokerAccounts)
      .values({ ownerId: "other-owner", accountName: "Schwab", brokerageLabel: "Schwab" }).returning();
    await connection.db.insert(portfolios).values({ accountId: foreign.id, name: "Foreign portfolio" });
  } finally {
    connection.client.close();
  }
  expect(await (await GET()).json()).toEqual(original);

  const added = await POST(new Request(endpoint + "?ownerId=other-owner", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Id": "other-owner" },
    body: JSON.stringify({ brokerage: "Schwab" }),
  }));
  expect(added.status).toBe(201);
  const { data: schwab } = await added.json();
  expect(schwab).toMatchObject({ accountName: "Schwab", expectedFormat: "neutral" });

  execFileSync(process.execPath, ["--import", "tsx", "scripts/seed.ts"], { env: { ...process.env, DB_URL: url } });
  expect(await (await GET()).json()).toEqual({ ok: true, data: [...original.data, schwab] });
});

test("roll back account creation if the Default portfolio insert fails", async () => {
  const connection = await connectDatabase({ url });
  try {
    await connection.client.execute(
      "CREATE TRIGGER fail_portfolio BEFORE INSERT ON portfolios BEGIN SELECT RAISE(ABORT, 'forced failure'); END;",
    );
    const response = await post({ brokerage: "Tastytrade" });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        code: "ACCOUNT_STORAGE_UNAVAILABLE",
        message: "Could not save the brokerage account. Try again.",
        issues: [],
      },
    });
    expect(await connection.db.select().from(brokerAccounts)).toEqual([]);
    expect(await connection.db.select().from(portfolios)).toEqual([]);

    await connection.client.execute("DROP TRIGGER fail_portfolio");
    const retry = await post({ brokerage: "Tastytrade" });
    expect(retry.status).toBe(201);
    expect(await retry.json()).toMatchObject({ data: { accountName: "Tastytrade" } });
  } finally {
    connection.client.close();
  }
});
