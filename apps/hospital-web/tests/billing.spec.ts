import { expect, test } from "@playwright/test";

/**
 * P-05: the billing list and invoice detail must tell the same money story.
 * Seeded fixture INV-SEED-00001 is PKR 1500.00 issued (wumi-health/supabase/seed.sql),
 * so the two-decimal shared formatter is measurable here, not assumed.
 */
test("billing list and invoice detail agree on amount and status", async ({ page }) => {
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "Invoices", exact: true, level: 1 })).toBeVisible();

  const row = page.getByRole("row", { name: /INV-SEED-00001/ });
  await expect(row).toContainText("PKR 1,500.00");
  await expect(row.getByText("Issued", { exact: true })).toBeVisible();

  await row.getByRole("link", { name: "Open invoice" }).click();
  await expect(page).toHaveURL(/\/billing\/b1000000-0000-0000-0000-000000000001/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("PKR 1,500.00");
  await expect(page.getByRole("link", { name: "View statement" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Patient record/ })).toBeVisible();
});
