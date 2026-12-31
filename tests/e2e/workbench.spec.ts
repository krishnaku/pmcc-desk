import { expect, test } from "@playwright/test";

test("the local workbench starts without brokerage credentials", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Campaign workbench" })).toBeVisible();
});
