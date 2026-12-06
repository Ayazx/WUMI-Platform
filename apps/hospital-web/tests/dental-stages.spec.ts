import { expect, test } from "@playwright/test";
import { signInPatient, signInStaff } from "./support/staff";

const fixture = {
  encounter: process.env.WUMI_TEST_DENTAL_ENCOUNTER,
  service: process.env.WUMI_TEST_DENTAL_SERVICE,
};

test("one stage is approved, completed, billed and recalled while the other remains declined", async ({ page: clinician, browser, baseURL }) => {
  test.skip(!fixture.encounter || !fixture.service, "An isolated synthetic dental clinical fixture is required.");
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  test.setTimeout(90_000);
  clinician.setDefaultTimeout(15_000);
  const patientAccount = await browser.newContext({ baseURL, storageState: undefined });
  const cashierAccount = await browser.newContext({ baseURL, storageState: undefined });
  try {
    const visit = `/visits/${fixture.encounter}/dental`;
    await clinician.goto(visit);
    for (const tooth of ["55", "36"]) {
      await clinician.locator("select[name=service]").selectOption(fixture.service!);
      await clinician.getByLabel("Tooth number (FDI)").fill(tooth);
      await clinician.locator("form").filter({ has: clinician.getByRole("button", { name: "Save for patient review" }) }).locator("select[name=surface]").selectOption("occlusal");
      if (tooth === "55") {
        await clinician.getByLabel("Recall due (optional)").fill(
          new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
        );
      }
      await clinician.getByRole("button", { name: "Save for patient review" }).click();
      await expect(clinician.locator("li").filter({ hasText: `Tooth ${tooth}` })).toHaveCount(1);
    }

    const patient = await patientAccount.newPage();
    await signInPatient(patient);
    await patient.goto("/patient/dental");
    const first = patient.locator("section").filter({ hasText: "Tooth 55" });
    const second = patient.locator("section").filter({ hasText: "Tooth 36" });
    await first.getByRole("button", { name: "Approve this stage" }).click();
    await expect(first.getByRole("button", { name: "Withdraw approval" })).toBeVisible();
    await second.getByRole("button", { name: "Decline this stage" }).click();
    await expect(second.getByRole("button", { name: "Decline this stage" })).toHaveCount(0);

    await clinician.reload();
    const approved = clinician.locator("li").filter({ hasText: "Tooth 55" });
    const declined = clinician.locator("li").filter({ hasText: "Tooth 36" });
    await approved.getByRole("button", { name: "Sign completion" }).click();
    await expect(approved).toContainText("Signed complete");
    await expect(declined).toContainText("declined");
    await expect(declined.getByRole("button", { name: "Sign completion" })).toHaveCount(0);
    await approved.getByRole("button", { name: "Mark follow-up complete" }).click();
    await expect(approved).toContainText("Recall completed");

    const cashier = await cashierAccount.newPage();
    await signInStaff(cashier, "clinic.admin@wumihealth.dev");
    await cashier.goto("/billing/dental");
    const charge = cashier.locator("li").filter({ hasText: "Synthetic dental filling" });
    await expect(charge).toHaveCount(1);
    await charge.getByRole("button", { name: "Prepare invoice charge" }).click();
    await expect(cashier).toHaveURL(/\/billing\/[0-9a-f-]+$/);
    const invoice = cashier.url();
    await cashier.goto("/billing/dental");
    await charge.getByRole("link", { name: "Open invoice" }).click();
    await expect(cashier).toHaveURL(invoice);
  } finally {
    await patientAccount.close();
    await cashierAccount.close();
  }
});
