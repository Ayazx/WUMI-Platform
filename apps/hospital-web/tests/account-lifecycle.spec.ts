import { expect, test } from "@playwright/test";
import { signInPatient } from "./support/staff";

test.use({ storageState: { cookies: [], origins: [] } });

test("patient opens account settings from profile and signs out of this browser", async ({ page, context }) => {
  await signInPatient(page);
  await page.goto("/patient/profile");
  await page.getByRole("link", { name: /Account settings · Email/ }).click();
  await expect(page.getByRole("heading", { name: "Sign-in email" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account phone" })).toBeVisible();
  const second = await context.newPage();
  await second.goto("/patient/profile");
  await page.locator("summary").filter({ hasText: "Account and appearance" }).click();
  const response = page.waitForResponse(r => new URL(r.url()).pathname === "/auth/signout");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  expect((await response).status()).toBe(303);
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await second.reload();
  await expect(second).toHaveURL(/\/login(?:\?|$)/);
});
