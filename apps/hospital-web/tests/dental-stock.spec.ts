import { expect, test } from "@playwright/test";

test("dental stock records a partial receipt, material use and a practice expense", async ({ page, baseURL }) => {
  test.skip(process.env.WUMI_TEST_DENTAL_STOCK !== "1", "An isolated dental-enabled synthetic facility is required.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  const stamp = Date.now().toString();
  const itemName = `Synthetic dental kit ${stamp}`;
  const orderRef = `DENTAL-PO-${stamp}`;
  const batch = `SYNTH-${stamp}`;
  const vendor = `Synthetic dental vendor ${stamp}`;

  await page.goto("/billing/dental/stock");
  await expect(page.getByRole("heading", { name: "Dental inventory" })).toBeVisible();
  const register = page.locator("form").filter({ has: page.getByRole("button", { name: "Save material" }) });
  await register.getByRole("textbox", { name: "Item name" }).fill(itemName);
  await register.getByRole("textbox", { name: "Stock code" }).fill(`KIT-${stamp}`);
  await register.locator("select[name=unit]").selectOption("kit");
  await register.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The stock item was saved." })).toBeVisible();

  const purchase = page.locator("form").filter({ has: page.getByRole("button", { name: "Record purchase order" }) });
  const selector = purchase.locator("select[name=item]");
  const item = selector.locator("option").filter({ hasText: itemName });
  await selector.selectOption(await item.getAttribute("value") ?? "");
  await purchase.getByRole("textbox", { name: "Supplier" }).fill(vendor);
  await purchase.getByRole("textbox", { name: "Order reference" }).fill(orderRef);
  await purchase.getByRole("spinbutton", { name: "Order quantity" }).fill("10");
  await purchase.getByRole("spinbutton", { name: "Unit cost (PKR)" }).fill("350.25");
  await purchase.getByRole("button", { name: "Record purchase order" }).click();

  const order = page.locator("li").filter({ hasText: `${itemName} · ${orderRef}` });
  await order.getByRole("textbox", { name: "Batch", exact: true }).fill(batch);
  await order.getByRole("textbox", { name: "Receipt reference", exact: true }).fill(`REC-${stamp}`);
  await order.getByRole("spinbutton", { name: "Received quantity" }).fill("6");
  await order.getByRole("button", { name: "Receive stock" }).click();
  await expect(order).toContainText("Part received");
  await expect(order).toContainText("6/10 units");

  const lot = page.locator("li").filter({ hasText: `${itemName} · Batch ${batch}` })
    .filter({ has: page.getByRole("button", { name: "Record stock movement" }) });
  await lot.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await lot.getByRole("button", { name: "Record stock movement" }).click();
  await expect(lot).toContainText("4 of 6 kits remain");
  await expect(page.locator("li").filter({ hasText: `Receipt REC-${stamp}` })).toContainText(orderRef);

  const expense = page.locator("form").filter({ has: page.getByRole("button", { name: "Record expense" }) });
  await expense.locator("select[name=category]").selectOption("maintenance");
  await expense.getByRole("textbox", { name: "Vendor", exact: true }).fill(vendor);
  await expense.getByRole("textbox", { name: "Expense receipt reference" }).fill(`EXP-${stamp}`);
  await expense.getByRole("spinbutton", { name: "Expense amount (PKR)" }).fill("1400");
  await expense.getByRole("button", { name: "Record expense" }).click();
  await expect(page.locator("li").filter({ hasText: `Receipt EXP-${stamp}` })).toContainText("Maintenance");
});
