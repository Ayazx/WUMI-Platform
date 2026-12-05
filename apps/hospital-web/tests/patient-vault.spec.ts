import { expect } from "@playwright/test";
import { test } from "./support/release";

test.use({ role: "patient" });

test("the seeded patient can unlock and re-lock the vault across page loads", async ({ page }) => {
  await page.goto("/patient/consents");
  const unlock = page.getByRole("button", { name: "Unlock for five minutes", exact: true });
  const lock = page.getByRole("button", { name: "Lock vault now", exact: true });
  const expires = page.getByText("Vault unlocked until", { exact: false });

  // An interrupted run may have left a short-lived grant on this synthetic account.
  await expect(unlock.or(expires).first()).toBeVisible();
  if (await expires.isVisible()) await lock.click();
  await expect(unlock).toBeVisible();
  try {
    await page.getByLabel("Six-digit vault PIN", { exact: true }).fill(process.env.WUMI_TEST_VAULT_PIN ?? "246810");
    await unlock.click();
    await expect(expires).toBeVisible();
    await page.reload();
    await expect(expires).toBeVisible();
  } finally {
    if (await lock.isVisible()) await lock.click();
  }
  await expect(unlock).toBeVisible();
  await page.reload();
  await expect(unlock).toBeVisible();
  await expect(expires).toHaveCount(0);
});
