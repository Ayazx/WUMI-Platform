import { expect } from "@playwright/test";
import { openRoute, test } from "./support/release";
import { seedQuery } from "./support/seed";
import { seedPassword, signInPatient } from "./support/staff";

test.use({ role: "lab.tech" });

function newLabOrder(code: string, label: string, completed = false) {
  return seedQuery(`INSERT INTO public.service_requests (
    patient_id, organization_id, requester_id, encounter_id, status, intent, code_system, code_code,
    code_display, fulfillment_actor, accepted_by, accepted_by_org, accepted_at, visibility_scope
  )
  SELECT patient_id, organization_id, requester_id, encounter_id, :'state', intent, code_system,
    :'code', :'label', fulfillment_actor, accepted_by, accepted_by_org, now(), visibility_scope
  FROM public.service_requests
  WHERE id='5a000000-0000-0000-0000-0000000000a3' RETURNING id;`,
  { code, label, state: completed ? "completed" : "active" });
}

test("a released narrative is visible in the lab without invented measurements", async ({ page }) => {
  const order = newLabOrder("3016-3", "QA TSH narrative report", true);
  const conclusion = "Verified synthetic laboratory conclusion";
  seedQuery(`INSERT INTO public.diagnostic_reports (
    patient_id, organization_id, service_request_id, status, code_system, code_code,
    code_display, conclusion_cipher, issued_at
  )
  SELECT patient_id, accepted_by_org, id, 'final', code_system, code_code,
    code_display, authz.encrypt_phi(:'conclusion'), now()
  FROM public.service_requests WHERE id=:'order';`, { order, conclusion });
  await openRoute(page, "/lab/" + order, "Released results");
  await expect(page.getByText(conclusion, { exact: true })).toBeVisible();
  await expect(page.getByText("No structured measurements", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print lab report" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft results" })).toHaveCount(0);
});

test("HbA1c can be captured in percent and released through the normal result-entry path", async ({ page, browser, baseURL }, testInfo) => {
  const reportTitle = `QA HbA1c ${Date.now()}`;
  const order = newLabOrder("4548-4", reportTitle);
  await openRoute(page, "/lab/" + order, "Enter results");
  const field = page.getByLabel(/Value for 4548-4/);
  await expect(field).toBeVisible();
  await field.fill("6.1");
  await page.getByRole("button", { name: "Save draft results" }).click();
  await expect(page.getByRole("status")).toContainText(/saved 1 result/i);
  await page.getByRole("link", { name: "Review saved results" }).click();
  const release = page.getByRole("button", { name: "Sign and release" });
  await page.getByLabel("Password to sign the report").fill(seedPassword);
  await release.click();
  await expect(page.getByRole("status")).toContainText(/report released/i);
  await openRoute(page, "/lab/" + order, "Released results");
  await expect(page.getByText("6.1 %", { exact: true })).toBeVisible();
  await expect(page.getByText("No saved reference range", { exact: true })).toBeVisible();

  const patient = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    const reportPage = await patient.newPage();
    await signInPatient(reportPage);
    await reportPage.goto("/patient/reports");
    const report = reportPage.locator("details[data-lab-report]").filter({
      has: reportPage.getByRole("heading", { name: reportTitle, exact: true }),
    });
    await expect(report).toHaveCount(1);
    if ((await report.getAttribute("open")) === null) {
      await report.locator("summary").click();
    }
    await expect(report.getByText("6.1 %", { exact: true })).toBeVisible();
    await expect(reportPage.getByRole("button", { name: "Print lab reports" })).toBeVisible();
    await report.screenshot({ path: testInfo.outputPath("released-synthetic-hba1c.png"), animations: "disabled" });
  } finally {
    await patient.close();
  }
});
