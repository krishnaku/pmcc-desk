import { expect, test } from "@playwright/test";

test("the local account list starts without brokerage credentials", async ({ page }) => {
  const response = await page.goto("/accounts");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("banner").getByText("PMCC Desk", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Brokerage accounts" })).toBeVisible();
});
