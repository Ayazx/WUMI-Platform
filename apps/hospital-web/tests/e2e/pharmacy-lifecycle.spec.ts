import { expect } from "@playwright/test";
import { openRoute, scanAA, test, themes } from "../support/release";

// PH01–PH07: lot-tracked stock, recalls, returns and shift reconciliation.
test.use({ role: "pharmacist" });

for (const theme of themes) {
  test(`pharmacy stock and reconciliation pass WCAG 2.2 AA in the ${theme} theme`, async ({ page }) => {
    await openRoute(page, "/pharmacy/inventory", "Stock, lots and recalls", theme);
    await scanAA(page);
    await openRoute(page, "/pharmacy/reconciliation", "Shift reconciliation", theme);
    await scanAA(page);
  });
}

test("receiving fails closed without a verified product catalog", async ({ page }) => {
  await openRoute(page, "/pharmacy/inventory", "Stock, lots and recalls");
  const unavailable = page.getByText("Receiving is unavailable: no verified product catalog snapshot");
  const receive = page.getByRole("button", { name: "Receive stock" });
  if (await unavailable.isVisible()) {
    await expect(receive).toHaveCount(0);
  } else {
    await expect(page.getByText(/Verified catalog: .* version/)).toBeVisible();
    await expect(receive).toBeVisible();
  }
});

test("the workspace tabs link stock and reconciliation", async ({ page }) => {
  await openRoute(page, "/pharmacy/inventory", "Stock, lots and recalls");
  await page.getByRole("link", { name: "Shift reconciliation" }).click();
  await expect(page.getByRole("heading", { name: "Shift reconciliation" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Substitution audit log" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Partial-fill balances" })).toBeVisible();
});

test("a received lot can be quarantined for recall and is never dispensable again", async ({ page }) => {
  test.skip(process.env.WUMI_TEST_PHARMACY_CATALOG !== "1",
    "Needs an isolated database with a synthetic, labelled verified catalog snapshot for the pharmacy's market.");
  const stamp = Date.now().toString();
  const lot = `SYN-LOT-${stamp}`;
  const expiry = new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10);

  await openRoute(page, "/pharmacy/inventory", "Stock, lots and recalls");
  await page.getByRole("button", { name: "Receive stock" }).click();
  const dialog = page.getByRole("dialog", { name: "Receive stock" });
  const product = dialog.locator("select[name=product]");
  await product.selectOption({ index: 1 });
  await dialog.getByRole("textbox", { name: "Lot number" }).fill(lot);
  await dialog.getByLabel("Expiry date").fill(expiry);
  await dialog.getByRole("spinbutton", { name: "Quantity received" }).fill("30");
  await dialog.getByRole("textbox", { name: "Supplier delivery reference" }).fill(`SYN-DN-${stamp}`);
  await dialog.getByRole("button", { name: "Record receipt" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The stock receipt and its lot were recorded." })).toBeVisible();

  const row = page.locator("li").filter({ hasText: lot }).filter({ has: page.getByRole("button", { name: "Quarantine for recall" }) });
  await expect(row).toContainText("30 tablet");
  await expect(row).toContainText("Available");
  await row.getByRole("textbox", { name: "Recall notice reference" }).fill(`SYN-RECALL-${stamp}`);
  await row.getByRole("button", { name: "Quarantine for recall" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The lot was quarantined for recall." })).toBeVisible();

  const quarantined = page.locator("li").filter({ hasText: lot }).first();
  await expect(quarantined).toContainText("Recall quarantine");
  await expect(quarantined.getByRole("button", { name: "Quarantine for recall" })).toHaveCount(0);
  await expect(quarantined.getByRole("button", { name: /Record disposal of 30 tablet/ })).toBeVisible();
});
