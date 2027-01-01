import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { AccountSummary } from "@/domain/accounts";
import { connectDatabase } from "@/infrastructure/db/client";
import { brokerAccounts, portfolios } from "@/infrastructure/db/schema";

const dashboardSections = ["Active Campaigns", "Capital & Risk", "Historical"];

function accountDashboard(page: Page, accountName: string, scope = "All portfolios") {
  return page.getByRole("region", { name: accountName + " dashboard · " + scope, exact: true });
}

function portfolioSelector(page: Page) {
  return page.getByRole("combobox", { name: "Portfolio", exact: true });
}

test("set up accounts and navigate between the list and dashboards", async ({ page, request }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "Brokerage accounts" });
  const heading = section.getByRole("heading", { name: "Brokerage accounts" });
  const emptyMessage = section.getByText("No brokerage accounts yet.");
  const addAccount = section.getByRole("button", { name: "Add account", exact: true });
  const table = section.getByRole("table", { name: "Brokerage accounts" });
  const rows = table.locator("tbody").getByRole("row");
  const form = section.getByRole("form", { name: "Add brokerage account" });
  const brokerage = form.getByRole("combobox", { name: "Brokerage", exact: true });
  const accountName = form.getByLabel("Account name");
  const cancel = form.getByRole("button", { name: "Cancel" });
  const portfolio = portfolioSelector(page);

  await expect(emptyMessage).toBeVisible();
  await expect(addAccount).toHaveCount(1);
  await expect(emptyMessage.locator("..").getByRole("button", { name: "Add account", exact: true })).toBeVisible();
  expect((await addAccount.boundingBox())!.y).toBeGreaterThan((await emptyMessage.boundingBox())!.y);
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expect(page.getByText("Campaign workbench", { exact: true })).toHaveCount(0);
  for (const name of dashboardSections) {
    await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  }

  await addAccount.click();
  await cancel.click();
  await expect(form).toHaveCount(0);
  await expect(emptyMessage).toBeVisible();
  expect(await (await request.get("/api/accounts")).json()).toEqual({ ok: true, data: [] });

  await addAccount.click();
  await brokerage.selectOption("Tastytrade");
  await expect(accountName).toHaveValue("Tastytrade");
  await expect(form.getByText("Default", { exact: true })).toBeVisible();
  await expect(form.getByText("Tastytrade transaction history CSV")).toBeVisible();
  await accountName.fill("Main");
  const [created] = await Promise.all([
    page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/accounts" && response.request().method() === "POST"),
    form.getByRole("button", { name: "Confirm account" }).click(),
  ]);
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toEqual({ brokerage: "Tastytrade", accountName: "Main" });
  const createdAccount = await created.json();
  expect(createdAccount).toEqual({
    ok: true,
    data: {
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      accountName: "Main",
      brokerage: "Tastytrade",
      expectedFormat: "tastytrade",
      portfolios: [{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), name: "Default" }],
    },
  });

  await expect(page.getByRole("heading", { name: "Main", exact: true })).toBeVisible();
  const mainPath = new URL(page.url()).pathname;
  expect(mainPath).toBe("/accounts/" + createdAccount.data.id);
  await expect(portfolio).toHaveValue("");
  await expect(portfolio.locator("option")).toHaveText(["All portfolios", "Default"]);
  await expect(page.getByText("Tastytrade", { exact: true })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  for (const name of dashboardSections) {
    await expect(accountDashboard(page, "Main").getByRole("heading", { name, exact: true })).toBeVisible();
  }

  const listed = await page.goto("/api/accounts");
  expect(listed?.status()).toBe(200);
  expect(await listed?.json()).toEqual({ ok: true, data: [createdAccount.data] });

  await page.goto("/");
  await expect(page).toHaveURL(mainPath);
  await expect(accountDashboard(page, "Main")).toBeVisible();
  await page.getByRole("link", { name: "All accounts" }).click();
  await expect(page).toHaveURL("/accounts");
  await page.reload();
  await expect(page).toHaveURL("/accounts");
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByRole("link", { name: "Main" })).toHaveAttribute("href", mainPath);
  await expect(addAccount).toHaveCount(1);
  await expect(heading.locator("..").getByRole("button", { name: "Add account", exact: true })).toBeVisible();
  expect((await addAccount.boundingBox())!.x).toBeGreaterThan((await heading.boundingBox())!.x);
  expect((await addAccount.boundingBox())!.y).toBeLessThan((await table.boundingBox())!.y);
  await expect(table.getByRole("columnheader")).toHaveText(["Account", "Brokerage", "Portfolios", "Expected CSV format"]);
  await expect(rows.first().getByRole("cell")).toHaveText(["Tastytrade", "Default", "Tastytrade transaction history CSV"]);

  for (const accountId of ["00000000-0000-4000-8000-000000000000", ".."]) {
    await page.goto("/?account=" + accountId);
    await expect(page).toHaveURL("/accounts");
    await expect(rows.getByRole("link")).toHaveText(["Main"]);
    await expect(portfolio).toHaveCount(0);
  }

  await addAccount.click();
  await brokerage.selectOption("Schwab");
  await expect(form.getByText("Neutral CSV", { exact: true })).toBeVisible();
  await brokerage.selectOption("Other");
  await expect(form.getByText("Neutral CSV", { exact: true })).toBeVisible();
  await cancel.click();
  await expect(form).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await expect(page).toHaveURL("/accounts");

  await addAccount.click();
  await brokerage.selectOption("Tastytrade");
  await expect(accountName).toHaveValue("Tastytrade");
  await accountName.fill("Condors");
  await form.getByRole("button", { name: "Confirm account" }).click();
  await expect(accountDashboard(page, "Condors")).toBeVisible();
  const condorsPath = new URL(page.url()).pathname;
  expect(condorsPath).not.toBe(mainPath);
  await expect(portfolio).toHaveValue("");
  await expect(page.getByRole("table")).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL(condorsPath);
  await expect(accountDashboard(page, "Condors")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Main", exact: true })).toHaveCount(0);

  const condorsId = condorsPath.slice("/accounts/".length);
  await page.goto("/?account=" + condorsId);
  await expect(page).toHaveURL(condorsPath);
  await expect(accountDashboard(page, "Condors")).toBeVisible();

  await page.goto("/");
  await expect(page).toHaveURL("/");
  await expect(rows).toHaveCount(2);
  await expect(rows.getByRole("link")).toHaveText(["Main", "Condors"]);
  await expect(addAccount).toHaveCount(1);
  await expect(table.getByRole("button")).toHaveCount(0);
  await expect(section.getByText("Selected", { exact: true })).toHaveCount(0);
  await expect(section.locator("select, input, textarea, [contenteditable]")).toHaveCount(0);
  await expect(section.getByRole("button", { name: /edit|delete/i })).toHaveCount(0);
  for (const name of dashboardSections) {
    await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  }
  for (const row of await rows.all()) {
    await expect(row.getByRole("cell")).toHaveText(["Tastytrade", "Default", "Tastytrade transaction history CSV"]);
  }

  await addAccount.focus();
  await page.keyboard.press("Tab");
  await expect(rows.getByRole("link", { name: "Main" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(mainPath);
  await expect(accountDashboard(page, "Main")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(rows.getByRole("link")).toHaveText(["Main", "Condors"]);

  const { data: accounts }: { data: AccountSummary[] } = await (await request.get("/api/accounts")).json();
  const [main, condors] = accounts;
  expect(accounts).toHaveLength(2);
  expect(mainPath).toBe("/accounts/" + main.id);
  expect(condorsPath).toBe("/accounts/" + condors.id);
  expect(accounts.map((account) => account.portfolios.map(({ name }) => name))).toEqual([["Default"], ["Default"]]);
  expect(main.portfolios[0].id).not.toBe(condors.portfolios[0].id);
});

test("validate dashboard scope and keep navigation within the current owner’s accounts", async ({ page }) => {
  const directory = process.env.PMCC_PLAYWRIGHT_DB_DIRECTORY;
  if (!directory) throw new Error("The Playwright scratch database is unavailable.");
  const { client, db } = await connectDatabase({ url: "file:" + join(directory, "workbench.db") });
  const { scopedAccountId, retirementAccountId, foreignAccountId, growthId } = await db.transaction(async (tx) => {
    const [multiple, single, , foreign] = await tx.insert(brokerAccounts).values([
      { ownerId: "local-owner", accountName: "Strategies", brokerageLabel: "Other" },
      { ownerId: "local-owner", accountName: "Retirement", brokerageLabel: "Schwab" },
      { ownerId: "local-owner", accountName: "Unlabeled fixture" },
      { ownerId: "foreign-owner", accountName: "Hidden account" },
    ]).returning();
    const [growth] = await tx.insert(portfolios).values([
      { accountId: multiple.id, name: "Growth" },
      { accountId: multiple.id, name: "Income" },
      { accountId: single.id, name: "Long Term" },
      { accountId: foreign.id, name: "Hidden portfolio" },
    ]).returning();
    return {
      scopedAccountId: multiple.publicId,
      retirementAccountId: single.publicId,
      foreignAccountId: foreign.publicId,
      growthId: growth.publicId,
    };
  }).finally(() => client.close());

  const list = page.getByRole("table", { name: "Brokerage accounts" });
  const row = (name: string) => list.getByRole("row").filter({ has: page.getByRole("link", { name, exact: true }) });
  const scopedPath = "/accounts/" + scopedAccountId;
  const growthPath = scopedPath + "?portfolio=" + growthId;
  const retirementPath = "/accounts/" + retirementAccountId;
  const selector = portfolioSelector(page);

  await page.goto("/accounts");
  await expect(row("Strategies").getByRole("cell")).toHaveText(["Other", "2 portfolios", "Neutral CSV"]);
  await expect(row("Retirement").getByRole("cell")).toHaveText(["Schwab", "Long Term", "Neutral CSV"]);
  await expect(row("Unlabeled fixture").getByRole("cell")).toHaveText(["Unlabeled brokerage", "None", "Neutral CSV"]);
  await expect(list.getByRole("link", { name: "Hidden account" })).toHaveCount(0);

  await page.getByRole("link", { name: "Strategies", exact: true }).click();
  await expect(page).toHaveURL(scopedPath);
  await expect(selector.locator("option")).toHaveText(["All portfolios", "Growth", "Income"]);
  await selector.selectOption({ label: "Growth" });
  await expect(page).toHaveURL(growthPath);
  await expect(selector).toHaveValue(growthId);
  await expect(accountDashboard(page, "Strategies", "Growth").getByRole("heading")).toHaveText(dashboardSections);
  await page.reload();
  await expect(page).toHaveURL(growthPath);
  await expect(selector).toHaveValue(growthId);

  await selector.selectOption({ label: "All portfolios" });
  await expect(page).toHaveURL(scopedPath);
  await expect(accountDashboard(page, "Strategies").getByRole("heading")).toHaveText(dashboardSections);
  await page.goBack();
  await expect(page).toHaveURL(growthPath);
  await expect(selector).toHaveValue(growthId);
  await page.goForward();
  await expect(page).toHaveURL(scopedPath);
  await expect(selector).toHaveValue("");

  await page.goto("/?account=" + scopedAccountId + "&portfolio=" + growthId);
  await expect(page).toHaveURL(growthPath);
  await expect(selector).toHaveValue(growthId);
  await page.getByRole("link", { name: "All accounts" }).click();
  await page.getByRole("link", { name: "Retirement", exact: true }).click();
  await expect(page).toHaveURL(retirementPath);
  await expect(selector.locator("option")).toHaveText(["All portfolios", "Long Term"]);
  await expect(selector).toHaveValue("");

  await page.goto(retirementPath + "?portfolio=" + growthId);
  await expect(page).toHaveURL(retirementPath);
  await expect(selector).toHaveValue("");
  await page.goto(scopedPath + "?portfolio=invalid");
  await expect(page).toHaveURL(scopedPath);
  await expect(selector).toHaveValue("");

  for (const unavailablePath of ["/accounts/invalid", "/accounts/" + foreignAccountId, "/?account=" + foreignAccountId]) {
    await page.goto(unavailablePath);
    await expect(page).toHaveURL("/accounts");
    await expect(list).toBeVisible();
    await expect(page.getByRole("link", { name: "Hidden account" })).toHaveCount(0);
    await expect(selector).toHaveCount(0);
  }
});

test("retain the account name and allow retry after a save fails", async ({ page }) => {
  const gate = Promise.withResolvers<void>();
  let submissions = 0;
  await page.route("**/api/accounts", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }

    submissions += 1;
    if (submissions === 1) {
      await gate.promise;
      await route.fulfill({
        status: 503,
        json: {
          ok: false,
          error: { code: "ACCOUNT_STORAGE_UNAVAILABLE", message: "Could not save the brokerage account. Try again.", issues: [] },
        },
      });
      return;
    }

    expect(route.request().postDataJSON()).toEqual({ brokerage: "Other", accountName: "Stocks" });
    await route.continue();
  });

  await page.goto("/accounts");
  await page.getByRole("button", { name: "Add account", exact: true }).click();
  const form = page.getByRole("form", { name: "Add brokerage account" });
  await form.getByRole("combobox", { name: "Brokerage", exact: true }).selectOption("Other");
  await form.getByLabel("Account name").fill("Stocks");
  const confirm = form.getByRole("button", { name: "Confirm account" });
  await confirm.click();
  try {
    await expect(form.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await expect(form.getByRole("button", { name: "Cancel" })).toBeDisabled();
  } finally {
    gate.resolve();
  }
  await expect(form.getByRole("alert")).toHaveText("Could not save the brokerage account. Try again.");
  await expect(form.getByLabel("Account name")).toHaveValue("Stocks");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(form).toHaveCount(0);
  await expect(accountDashboard(page, "Stocks")).toBeVisible();
  expect(submissions).toBe(2);
});
