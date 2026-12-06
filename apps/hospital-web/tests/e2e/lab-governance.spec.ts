import { expect } from "@playwright/test";
import { openRoute, scanAA, test, themes } from "../support/release";
import { seedQuery } from "../support/seed";
import { signInStaff } from "../support/staff";

// LB01–LB06: analyzer policy, specimen lineage, signed amendments and accession billing.
// Every value below is a labelled synthetic fixture, never a real reference interval.
test.use({ role: "lab.tech" });

function newLabOrder(label: string) {
  return seedQuery(`INSERT INTO public.service_requests (
    patient_id, organization_id, requester_id, encounter_id, status, intent, code_system, code_code,
    code_display, fulfillment_actor, accepted_by, accepted_by_org, accepted_at, visibility_scope
  )
  SELECT patient_id, organization_id, requester_id, encounter_id, 'active', intent, code_system,
    '2345-7', :'label', fulfillment_actor, accepted_by, accepted_by_org, now(), visibility_scope
  FROM public.service_requests
  WHERE id='5a000000-0000-0000-0000-0000000000a3' RETURNING id;`, { label });
}

for (const theme of themes) {
  test(`lab governance screens pass WCAG 2.2 AA in the ${theme} theme`, async ({ page }) => {
    await openRoute(page, "/lab/catalog", "Analyzer and interval policy", theme);
    await scanAA(page);
    await openRoute(page, "/lab/amendments", "Specimens, amendments and billing", theme);
    await scanAA(page);
  });
}

test("a technician proposes a policy but cannot approve it, and billing stays with administrators", async ({ page }) => {
  const analyzer = `SYNTHETIC analyzer ${Date.now()}`;
  await openRoute(page, "/lab/catalog", "Analyzer and interval policy");
  const propose = page.locator("form").filter({ has: page.getByRole("button", { name: "Propose policy" }) });
  await propose.locator("select[name=analyte]").selectOption("2345-7");
  await propose.getByRole("textbox", { name: "Analyzer" }).fill(analyzer);
  await propose.getByRole("textbox", { name: "Method" }).fill("Synthetic method");
  await propose.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic serum");
  await propose.getByRole("textbox", { name: "Unit" }).fill("mg/dL");
  await propose.getByRole("spinbutton", { name: "Lower limit" }).fill("10");
  await propose.getByRole("spinbutton", { name: "Upper limit" }).fill("20");
  await propose.getByRole("spinbutton", { name: "Critical low" }).fill("5");
  await propose.getByRole("spinbutton", { name: "Critical high" }).fill("30");
  await propose.getByRole("button", { name: "Propose policy" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The policy was proposed." })).toBeVisible();

  const row = page.locator("tr").filter({ hasText: analyzer });
  await expect(row).toContainText("Awaiting approval");
  await expect(row).toContainText("10 – 20 mg/dL");
  await expect(row).toContainText("< 5 or > 30 mg/dL");
  await expect(row.getByRole("button", { name: "Approve policy" })).toHaveCount(0);

  await openRoute(page, "/lab/amendments", "Specimens, amendments and billing");
  await expect(page.getByText("Accession billing is managed by lab administrators.")).toBeVisible();
});

test("an inconsistent policy is refused with a plain sentence", async ({ page }) => {
  await openRoute(page, "/lab/catalog", "Analyzer and interval policy");
  const propose = page.locator("form").filter({ has: page.getByRole("button", { name: "Propose policy" }) });
  await propose.locator("select[name=analyte]").selectOption("2345-7");
  await propose.getByRole("textbox", { name: "Analyzer" }).fill(`SYNTHETIC bad limits ${Date.now()}`);
  await propose.getByRole("textbox", { name: "Method" }).fill("Synthetic method");
  await propose.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic serum");
  await propose.getByRole("textbox", { name: "Unit" }).fill("mg/dL");
  await propose.getByRole("spinbutton", { name: "Lower limit" }).fill("10");
  await propose.getByRole("spinbutton", { name: "Upper limit" }).fill("20");
  // A critical high inside the reference interval is a contradiction the server refuses.
  await propose.getByRole("spinbutton", { name: "Critical high" }).fill("15");
  await propose.getByRole("button", { name: "Propose policy" }).click();
  await expect(page.getByText("Critical limits must sit outside the reference interval.")).toBeVisible();
});

test("a rejected specimen is recollected under a new barcode that names what it replaces", async ({ page }) => {
  const stamp = Date.now().toString();
  const label = `QA governance glucose ${stamp}`;
  newLabOrder(label);
  await openRoute(page, "/lab/amendments", "Specimens, amendments and billing");

  const order = page.locator("li").filter({ hasText: label }).filter({ has: page.getByRole("button", { name: "Accession" }) });
  await order.getByRole("textbox", { name: "Barcode" }).fill(`SYN-${stamp}-A`);
  await order.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic serum");
  await order.getByLabel("Collected (UTC)").fill(new Date(Date.now() - 60_000).toISOString().slice(0, 16));
  await order.getByRole("button", { name: "Accession" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The specimen was accessioned." })).toBeVisible();

  const first = page.locator("li").filter({ hasText: `SYN-${stamp}-A` }).filter({ has: page.getByRole("button", { name: "Reject specimen" }) });
  await first.locator("select[name=reason]").selectOption("hemolyzed");
  await first.getByRole("button", { name: "Reject specimen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The specimen was rejected" })).toBeVisible();

  // Reusing the barcode is refused: barcodes are unique at the lab.
  const again = page.locator("li").filter({ hasText: label }).filter({ has: page.getByRole("button", { name: "Accession" }) });
  await again.getByRole("textbox", { name: "Barcode" }).fill(`SYN-${stamp}-A`);
  await again.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic serum");
  await again.getByLabel("Collected (UTC)").fill(new Date(Date.now() - 60_000).toISOString().slice(0, 16));
  await again.getByRole("button", { name: "Accession" }).click();
  await expect(page.getByText("That barcode is already accessioned at this lab.")).toBeVisible();

  const retry = page.locator("li").filter({ hasText: label }).filter({ has: page.getByRole("button", { name: "Accession" }) });
  await retry.getByRole("textbox", { name: "Barcode" }).fill(`SYN-${stamp}-B`);
  await retry.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic serum");
  await retry.getByLabel("Collected (UTC)").fill(new Date(Date.now() - 60_000).toISOString().slice(0, 16));
  await retry.locator("select[name=replaces]").selectOption({ label: `Recollect of SYN-${stamp}-A` });
  await retry.getByRole("button", { name: "Accession" }).click();
  await expect(page.locator("li").filter({ hasText: `SYN-${stamp}-B` })).toContainText("replaces");
  // The order row also lists the barcode as a recollect option, so match the log row by its state.
  await expect(page.locator("li").filter({ hasText: `SYN-${stamp}-A` }).filter({ hasText: "Recollect requested (Hemolyzed)" })).toHaveCount(1);
});

test("a lab director cannot approve their own proposal", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  try {
    await signInStaff(page, "lab.admin@wumihealth.dev");
    const analyzer = `SYNTHETIC director ${Date.now()}`;
    await openRoute(page, "/lab/catalog", "Analyzer and interval policy");
    const propose = page.locator("form").filter({ has: page.getByRole("button", { name: "Propose policy" }) });
    await propose.locator("select[name=analyte]").selectOption("2345-7");
    await propose.getByRole("textbox", { name: "Analyzer" }).fill(analyzer);
    await propose.getByRole("textbox", { name: "Method" }).fill("Synthetic method");
    await propose.getByRole("textbox", { name: "Specimen type" }).fill("Synthetic plasma");
    await propose.getByRole("textbox", { name: "Unit" }).fill("mg/dL");
    await propose.getByRole("textbox", { name: "Clinical decision limit (optional)" }).fill("Synthetic decision note for test only");
    await propose.getByRole("button", { name: "Propose policy" }).click();
    const row = page.locator("tr").filter({ hasText: analyzer });
    await expect(row).toContainText("Awaiting a second lab director.");
    await expect(row.getByRole("button", { name: "Approve policy" })).toHaveCount(0);
    await row.getByRole("button", { name: "Retire" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The policy was retired." })).toBeVisible();
  } finally {
    await context.close();
  }
});
