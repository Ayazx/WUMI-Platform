import { expect, test } from "@playwright/test";

/**
 * P-08 — rails ledger uses the shared status vocabulary and money formatter.
 * The local dev seed has no rails entries, so the informative empty state is asserted; if a
 * facility later has entries, their status must still come from the domain vocabulary.
 */
test("rails ledger renders a truthful, readable ledger", async ({ page }) => {
  await page.goto("/rails");
  await expect(page.getByRole("heading", { name: "Payments & settlements" })).toBeVisible();

  const headers = page.getByRole("columnheader");
  await expect(headers.filter({ hasText: "Accrued" })).toBeVisible();
  await expect(headers.filter({ hasText: "Invoice" })).toBeVisible();
  await expect(headers.filter({ hasText: "Collected" })).toBeVisible();
  await expect(headers.filter({ hasText: "Platform fee" })).toBeVisible();
  await expect(headers.filter({ hasText: "Status" })).toBeVisible();

  const rows = page.locator("tbody tr");
  const firstCells = rows.first().locator("td");
  // The empty state is itself one colSpan cell, not a data row.
  if ((await rows.count()) === 0 || (await firstCells.count()) === 1) {
    await expect(page.getByText(/No platform fees recorded yet/i)).toBeVisible();
  } else {
    const status = await firstCells.last().innerText();
    expect(["accrued", "invoiced", "settled"]).toContain(status.trim().toLowerCase());
    const base = await firstCells.nth(2).innerText();
    expect(base).toMatch(/^PKR [\d,]+\.\d{2}$/);
  }
});
