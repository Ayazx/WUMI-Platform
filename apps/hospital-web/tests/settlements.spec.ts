import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { openRoute, scanAA, test, themes } from "./support/release";
import { seedQuery } from "./support/seed";

test.use({ role: "clinic.admin" });

for (const theme of themes) {
  test(`settlement batch reconciles a ledger entry, exports CSV and prints (${theme})`, async ({ page }) => {
    const number = "INV-QA-" + randomUUID();
    // Mirror the rich demo's paid invoice and immutable accrual in one atomic fixture.
    seedQuery(`WITH invoice AS (
      INSERT INTO public.invoices
        (organization_id, patient_id, number, status, currency, subtotal, total, amount_paid, issued_at, created_by)
      SELECT organization_id, patient_id, :'number', 'paid', 'PKR', 1200, 1200, 1200, now(), (SELECT id FROM auth.users WHERE email='clinic.admin@wumihealth.dev')
      FROM public.invoices WHERE number='INV-SEED-00001' RETURNING *
    ), payment AS (
      INSERT INTO public.payments (invoice_id, organization_id, amount, method, received_by, idempotency_key)
      SELECT id, organization_id, 1200, 'cash', created_by, gen_random_uuid() FROM invoice RETURNING *
    )
    INSERT INTO public.rails_entries
      (organization_id, invoice_id, payment_id, kind, source, base_amount, rate, fee_amount, currency, status)
    SELECT organization_id, invoice_id, id, 'rail_fee', 'payment', 1200, 0.025, 30, 'PKR', 'accrued' FROM payment;`,
    { number });

    await openRoute(page, "/rails", "Payments & settlements", theme);
    await expect(page.getByRole("row").filter({ hasText: number })).toContainText("PKR 30.00");
    const name = /settlement batches|view (settlement )?batch/i;
    const batches = page.getByRole("link", { name }).or(page.getByRole("button", { name }));
    await expect(batches).toBeVisible();
    await batches.click();
    await expect(page.getByRole("heading", { name: /settlement batch/i })).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: number });
    await expect(row).toContainText("PKR 1,200.00");
    await expect(row).toContainText("PKR 30.00");
    await scanAA(page);

    const csv = page.getByRole("link", { name: /csv/i }).or(page.getByRole("button", { name: /csv/i }));
    const [download] = await Promise.all([page.waitForEvent("download"), csv.click()]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
    const file = await download.path();
    expect(file).toBeTruthy();
    const lines = (await readFile(file!, "utf8")).split(/\r?\n/);
    expect(lines[0]).toMatch(/invoice/i);
    const entries = lines.filter(line => line.includes(number));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatch(/(?:^|,)"?(?:1,200|1200)(?:\.00)?"?(?:,|$)/);
    expect(entries[0]).toMatch(/(?:^|,)"?30(?:\.00)?"?(?:,|$)/);


    await page.evaluate(() => {
      document.documentElement.dataset.printCalls = "0";
      window.print = () => {
        const root = document.documentElement;
        root.dataset.printCalls = String(Number(root.dataset.printCalls) + 1);
      };
    });
    await page.getByRole("button", { name: /print/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-print-calls", "1");
    await page.emulateMedia({ media: "print" });
    await expect(row).toBeVisible();
  });
}
