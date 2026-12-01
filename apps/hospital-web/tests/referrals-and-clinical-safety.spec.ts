import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { chart, openRoute, scanAA, test, themes } from "./support/release";
import { seedQuery } from "./support/seed";
import { signInPatient } from "./support/staff";

const DEV_PATIENT_ID = "e0000000-0000-0000-0000-0000000000d1";

test("reception QR Health Card scanner opens, scans a card token into lookup, and closes with Escape", async ({
  page,
}) => {
  const cardToken = seedQuery(
    "SELECT card_token FROM public.patients WHERE id = :'id';",
    { id: DEV_PATIENT_ID },
  );
  const appId = seedQuery(
    "SELECT app_id FROM public.patients WHERE id = :'id';",
    { id: DEV_PATIENT_ID },
  );
  expect(cardToken.length).toBeGreaterThan(8);
  expect(appId).toMatch(/^WMH-/);

  await openRoute(page, "/reception", "Patient lookup");

  const trigger = page.getByRole("button", { name: "Scan QR Health Card" });
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Scan QR Health Card" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /start camera scanner/i }),
  ).toBeVisible();

  const tokenInput = dialog.getByLabel(/usb barcode scanner or paste qr token/i);
  await expect(tokenInput).toBeVisible();
  await expect(tokenInput).toBeFocused();
  await scanAA(page);

  // Close with Escape and verify focus restores to trigger button
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  // Re-open, submit Dev Patient's QR card token, and verify lookup populates
  await trigger.click();
  await expect(dialog).toBeVisible();
  await tokenInput.fill(cardToken);
  await dialog.getByRole("button", { name: "Look up patient" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole("link", { name: "Dev Patient" })).toBeVisible();
  await expect(page.getByRole("link", { name: appId })).toBeVisible();
});

test("prescribing safety preview detects Penicillin cross-reactivity and duplicate therapy in real time", async ({
  page,
}) => {
  await openRoute(page, chart, "Dev Patient");

  const draftInput = page.getByLabel(/allergy & duplicate safety check/i);
  await expect(draftInput).toBeVisible();

  // Type Amoxicillin 500mg -> triggers beta-lactam / Penicillin cross-reactivity alert
  await draftInput.fill("Amoxicillin 500mg");
  const allergyAlert = page
    .getByRole("alert")
    .filter({ hasText: /Allergy Cross-Reactivity Alert/i });
  await expect(allergyAlert).toBeVisible();
  await expect(allergyAlert).toContainText(/Penicillin/i);
  await expect(allergyAlert).toContainText(/β-lactam/i);

  const ackCheckbox = allergyAlert.getByRole("checkbox");
  await expect(ackCheckbox).toBeVisible();
  await ackCheckbox.check();
  await expect(ackCheckbox).toBeChecked();
  await scanAA(page);

  // Type Metformin 500mg -> triggers Duplicate Therapy Alert without allergy alert
  await draftInput.fill("Metformin 500mg");
  await expect(allergyAlert).toHaveCount(0);
  const duplicateAlert = page
    .getByRole("alert")
    .filter({ hasText: /Duplicate Therapy Alert/i });
  await expect(duplicateAlert).toBeVisible();
  await expect(duplicateAlert).toContainText(/metformin/i);
});

test("clinician creates urgent Cardiology referral, accepts it on worklist, and patient sees it on /patient/records", async ({
  page,
  browser,
  baseURL,
}) => {
  const uniqueIndication = `Exertional chest pain & ECG review QA ${randomUUID().slice(0, 8)}`;

  await openRoute(page, chart, "Dev Patient");

  const referBtn = page.getByRole("button", { name: "Refer to specialist" });
  await expect(referBtn).toBeVisible();
  await referBtn.click();

  const dialog = page.getByRole("dialog", { name: "Refer to specialist" });
  await expect(dialog).toBeVisible();
  await scanAA(page);

  await dialog.getByLabel("Target specialty").selectOption("Cardiology");
  await dialog.getByLabel("Priority").selectOption("urgent");
  await dialog.getByLabel("Clinical indication").fill(uniqueIndication);
  await dialog
    .getByLabel(/clinical notes/i)
    .fill("Baseline labs normal; requesting transthoracic echo.");
  await dialog.getByRole("button", { name: "Create referral" }).click();

  await expect(dialog).toBeHidden({ timeout: 15_000 });
  await expect(
    page.getByText("Specialist referral created and queued."),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(uniqueIndication)).toBeVisible({ timeout: 15_000 });

  // Open /worklist, verify referral is queued with urgent priority, and accept it
  await openRoute(page, "/worklist", "Clinician worklist");
  await expect(
    page.getByRole("button", { name: "Scan QR Health Card" }),
  ).toBeVisible();

  const referralRow = page
    .getByRole("row")
    .filter({ hasText: uniqueIndication });
  await expect(referralRow).toBeVisible({ timeout: 15_000 });
  await expect(referralRow).toContainText("Cardiology");
  await expect(referralRow).toContainText(/urgent/i);
  await expect(referralRow).toContainText(/pending/i);

  await referralRow.getByRole("button", { name: "Accept" }).click();
  await expect(
    page.getByText("Specialist referral accepted."),
  ).toBeVisible({ timeout: 15_000 });

  const acceptedRow = page
    .getByRole("row")
    .filter({ hasText: uniqueIndication });
  await expect(acceptedRow).toContainText(/accepted/i);

  // Patient signs in and views the accepted Cardiology referral on /patient/records and /patient/appointments
  const patientCtx = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const patientPage = await patientCtx.newPage();
    await signInPatient(patientPage, "patient@wumihealth.dev");

    await openRoute(patientPage, "/patient/records", "Medical Timeline");
    const referralsSection = patientPage.getByRole("region", {
      name: "Specialist Referrals",
    });
    await expect(referralsSection).toBeVisible();
    const referralItem = referralsSection
      .getByRole("listitem")
      .filter({ hasText: uniqueIndication });
    await expect(referralItem).toBeVisible();
    await expect(referralItem).toContainText("Cardiology");
    await expect(referralItem).toContainText(/accepted/i);
    await scanAA(patientPage);

    await openRoute(patientPage, "/patient/appointments", "Appointments");
    const apptReferralsSection = patientPage.getByRole("region", {
      name: "Specialist Referrals",
    });
    await expect(
      apptReferralsSection
        .getByRole("listitem")
        .filter({ hasText: uniqueIndication }),
    ).toBeVisible();
  } finally {
    await patientCtx.close();
  }
});

test.describe("Rails batches spacing & accessibility", () => {
  test.use({ role: "clinic.admin" });

  for (const theme of themes) {
    test(`/rails?view=batches has clean column separation and zero a11y violations (${theme})`, async ({
      page,
    }) => {
      await openRoute(page, "/rails", "Ledger entries", theme);
      await page.getByRole("link", { name: /settlement batches/i }).click();
      await expect(page.getByRole("heading", { name: /settlement batch/i })).toBeVisible();
      await expect(page).toHaveURL(/\/rails\?view=batches/);
      await scanAA(page);

      // Verify Net payout/payable currency cell never overlaps Status/Reconciliation badge
      for (const label of ["Closed period statements", "Daily settlement rollups"]) {
        const region = page.getByLabel(label);
        if ((await region.count()) > 0) {
          const firstRow = region.getByRole("listitem").first();
          const cells = firstRow.locator("> div");
          const count = await cells.count();
          expect(count).toBe(7);
          const netBox = await cells.nth(5).boundingBox();
          const statusBox = await cells.nth(6).boundingBox();
          expect(netBox).toBeTruthy();
          expect(statusBox).toBeTruthy();
          expect(netBox!.x + netBox!.width).toBeLessThanOrEqual(statusBox!.x + 1);
        }
      }
    });
  }
});
