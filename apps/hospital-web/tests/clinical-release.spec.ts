import { randomUUID } from "node:crypto";
import { expect, type Locator } from "@playwright/test";
import { chart, openRoute, scanAA, test, themes } from "./support/release";
import { seedQuery } from "./support/seed";
import { seedPassword } from "./support/staff";

async function checkPasswordInput(scope: Locator, label: RegExp) {
  const password = scope.getByLabel(label);
  await expect(password).toHaveAttribute("type", "password");
  await scope.getByRole("button", { name: "Reveal characters" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await scope.getByRole("button", { name: "Hide characters" }).click();
  await expect(password).toHaveAttribute("type", "password");
  return password;
}

test("timeline filters narrow the event list and All restores it", async ({ page }) => {
  await openRoute(page, chart, "Dev Patient");
  await page.getByRole("tab", { name: "History" }).click();
  const timeline = page.getByRole("region", { name: /timeline/i });
  const events = timeline.getByRole("listitem");
  await expect(events.first()).toBeVisible();
  const all = await events.allTextContents();
  const labs = events.filter({ has: page.getByText("Lab", { exact: true }) });
  const labEvents = await labs.allTextContents();
  expect(labEvents.length).toBeGreaterThan(0);
  expect(labEvents.length).toBeLessThan(all.length);
  await timeline.getByRole("button", { name: /^(labs?|lab results)$/i }).click();
  await expect(events).toHaveText(labEvents);
  await timeline.getByRole("button", { name: /^all( events)?$/i }).click();
  await expect(events).toHaveText(all);
});

function newRestrictedChart() {
  return seedQuery("INSERT INTO public.patients (app_id, given_name, family_name) VALUES (authz.issue_app_id(), 'QA', 'Consent') RETURNING id;");
}

for (const theme of themes) {
  test(`denied chart keeps consent and break-glass dialog accessible (${theme})`, async ({ page }) => {
    const patientId = newRestrictedChart();
    await openRoute(page, "/patients/" + patientId, /record is not open/i, theme);
    const trigger = page.getByRole("button", { name: "Request patient permission" });
    await expect(trigger).toBeVisible();
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Patient record access" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "Request permission" })).toHaveAttribute("aria-selected", "true");
    await scanAA(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.reload();
    await expect(page.getByRole("heading", { name: /record is not open/i })).toBeVisible();
  });
}

test("emergency access requires a reason and fresh authentication and records the grant", async ({ page }) => {
  const patientId = newRestrictedChart();
  const grants = () => seedQuery("SELECT count(*) FROM public.break_glass_grants WHERE patient_id=:'id';", { id: patientId });
  await openRoute(page, "/patients/" + patientId, /record is not open/i);
  const trigger = page.getByRole("button", { name: "Request patient permission" });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Emergency access" }).click();
  const reason = dialog.getByLabel(/reason|justification/i);
  const password = dialog.getByLabel(/password/i);
  const submit = dialog.getByRole("button", { name: /confirm|grant|activate|request access/i });
  await expect(reason).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");
  await password.fill(seedPassword);
  await expect(submit).toBeDisabled();
  await expect(dialog).toBeVisible();
  expect(grants()).toBe("0");
  await reason.fill("Synthetic emergency access QA verification");
  await password.fill("incorrect-test-input");
  await submit.click();
  await expect(page.getByText(/password.*(incorrect|accepted)|reauthentication failed/i)).toBeVisible();
  expect(grants()).toBe("0");
  await password.fill(seedPassword);
  await submit.click();
  await expect(dialog).toBeHidden();
  await expect.poll(grants).toBe("1");
  await page.reload();
  await page.getByRole("tab", { name: "History" }).click();
  const history = page.getByRole("tabpanel", { name: "History" });
  await expect(history.getByRole("heading", { name: "Recent results" })).toBeVisible();
});

test.describe("Dispensing", () => {
  test.use({ role: "pharmacist" });

  for (const [scenario, seed] of [["major", "f5"], ["contraindicated", "f4"]] as const) {
    test(`${scenario} interaction on a newly claimed prescription`, async ({ page }) => {
      // Copy the curated seed medication into a new request so retries never consume the original.
      const label = "QA " + scenario + " " + randomUUID();
      const id = seedQuery(`INSERT INTO public.medication_requests
        (patient_id, organization_id, encounter_id, status, intent, medication_code_system,
         medication_code_code, medication_code_display, dose_quantity, dose_unit, route, frequency,
         duration_days, dispense_quantity, refills_allowed, visibility_scope, priority)
        SELECT patient_id, organization_id, encounter_id, 'active', intent, medication_code_system,
          medication_code_code, :'label', dose_quantity, dose_unit, route, frequency,
          duration_days, dispense_quantity, refills_allowed, visibility_scope, priority
        FROM public.medication_requests WHERE id=:'seed' RETURNING id;`,
      { label, seed: "ed000000-0000-0000-0000-0000000000" + seed });
      expect(id).toMatch(/^[a-f0-9-]{36}$/);
      await openRoute(page, "/pharmacy", "Pharmacy inbox");
      const row = page.getByRole("listitem").filter({ has: page.locator(`input[name="requestId"][value="${id}"]`) });
      await row.getByRole("button", { name: "Claim prescription" }).click();
      await expect(page.getByRole("status")).toContainText(/claimed/i);
      if (scenario === "contraindicated") {
        const blocked = page.getByRole("listitem").filter({ has: page.getByText(label, { exact: true }) });
        await expect(blocked.getByText("Dispensing blocked", { exact: true })).toBeVisible();
        await expect(blocked.getByText(/contact the prescriber/i)).toBeVisible();
        await expect(blocked.getByRole("button", { name: "Dispense" })).toHaveCount(0);
        return;
      }

      const form = row.locator(`form[id="dispense-${id}"]`);
      const unit = form.getByLabel("Dispense unit");
      await unit.selectOption("tablet");
      const password = await checkPasswordInput(form, /password to dispense/i);
      const reasons = page.locator(`select[form="dispense-${id}"][name^="ack:"]`);
      await expect(reasons.first()).toBeVisible();
      const dispense = form.getByRole("button", { name: "Dispense" });
      await password.fill(seedPassword);
      await dispense.click();
      await expect(reasons.first()).toBeFocused();
      await expect(form).toBeVisible();
      async function acknowledge() {
        for (const reason of await reasons.all()) await reason.selectOption("prescriber_reviewed");
      }
      await acknowledge();
      await password.fill("incorrect-test-input");
      await dispense.click();
      await expect(page.getByRole("status")).toContainText(/password.*not accepted/i);
      await expect(form).toBeVisible();
      expect(seedQuery("SELECT count(*) FROM public.medication_dispenses WHERE medication_request_id=:'id';", { id })).toBe("0");
      // A rejected action reloads the form. This prescription has no established dispense unit.
      await unit.selectOption("tablet");
      await acknowledge();
      await password.fill(seedPassword);
      expect(await form.evaluate((element) => (element as HTMLFormElement).checkValidity())).toBe(true);
      await dispense.click();
      await expect(page.getByRole("status")).toContainText(/dispensed/i);
      await page.reload();
      await expect(form).toHaveCount(0);
      expect(seedQuery("SELECT count(*) FROM public.medication_dispenses WHERE medication_request_id=:'id';", { id })).toBe("1");
    });
  }
});

test.describe("Critical results", () => {
  test.use({ role: "lab.tech" });
  test("release a critical result with step-up, then acknowledge it as the ordering clinician", async ({ page, browser, baseURL }) => {
    const order = seedQuery(`INSERT INTO public.service_requests
      (patient_id, organization_id, requester_id, encounter_id, status, intent, code_system, code_code,
       code_display, fulfillment_actor, accepted_by, accepted_by_org, accepted_at, visibility_scope)
      SELECT patient_id, organization_id, requester_id, 'ec000000-0000-0000-0000-0000000000f6',
        'active', intent, code_system, code_code, 'QA critical lipid panel', fulfillment_actor,
        accepted_by, accepted_by_org, now(), visibility_scope
      FROM public.service_requests WHERE id='5a000000-0000-0000-0000-0000000000a3' RETURNING id;`);
    await openRoute(page, "/lab/" + order, "Enter results");
    await page.getByLabel("Value for 2571-8").fill("700");
    await page.getByRole("button", { name: "Save draft results" }).click();
    await expect(page.getByRole("status")).toContainText(/saved 1 result/i);
    await page.getByRole("link", { name: "Review saved results" }).click();
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Sign and release" }) });
    const report = await form.locator('input[name="reportId"]').inputValue();
    // The lab fixture supplies a reviewed critical flag on this test's own provisional result.
    expect(seedQuery(`UPDATE public.observations SET interpretation='HH', interpretation_overridden=true
      WHERE diagnostic_report_id=:'report' AND code_code='2571-8' AND status='preliminary' RETURNING interpretation;`,
    { report })).toBe("HH");
    await page.reload();
    await expect(page.getByText("Critically high (HH)", { exact: true })).toBeVisible();
    const password = await checkPasswordInput(form, /password to sign/i);
    await password.fill("incorrect-test-input");
    await form.getByRole("button", { name: "Sign and release" }).click();
    await expect(page.getByRole("status")).toContainText(/password.*not accepted/i);
    await expect(form).toBeVisible();
    await password.fill(seedPassword);
    await form.getByRole("button", { name: "Sign and release" }).click();
    await expect(page.getByRole("status")).toContainText(/report released/i);

    await openRoute(page, "/lab/" + order, "Released results");
    await expect(page.getByRole("button", { name: "Save draft results" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign and release" })).toHaveCount(0);

    // Multiple releases can coexist in this inbox. Give only our generated notification a
    // distinct fixture title, leaving its recipient, resource, read state and action untouched.
    const alertTitle = seedQuery(`UPDATE public.notifications SET title=title || ' ' || id::text
      WHERE resource_id=:'report' AND kind='result_critical'
        AND recipient_uid=(SELECT id FROM auth.users WHERE email='doctor@wumihealth.dev')
      RETURNING title;`, { report });
    expect(alertTitle).toMatch(/^A critical lab result is ready /);
    const context = await browser.newContext({ baseURL, storageState: "tests/.auth/state.json" });
    try {
      const doctor = await context.newPage();
      await openRoute(doctor, chart, "Dev Patient");
      await doctor.getByRole("button", { name: /notifications/i }).click();
      const alert = doctor.getByRole("dialog", { name: "Notifications" }).getByRole("listitem")
        .filter({ hasText: alertTitle });
      await expect(alert).toBeVisible();
      const acknowledge = alert.getByRole("button", { name: /acknowledge/i });
      await expect(acknowledge).toBeVisible();
      await acknowledge.click();
      await expect(alert).toContainText(/acknowledged/i);
      await doctor.reload();
      await doctor.getByRole("button", { name: /notifications/i }).click();
      await expect(alert).toContainText(/acknowledged/i);
      await expect(alert.getByRole("button", { name: /acknowledge critical result/i })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});

test("the same clinician gains and loses chart access with the patient's consent", async ({ page }) => {
  const id = newRestrictedChart();
  const path = "/patients/" + id;
  const identity = page.getByRole("heading", { name: "QA Consent", exact: true });
  await openRoute(page, path, /record is not open/i);
  await expect(identity).toHaveCount(0);

  // Model changes made by the patient in the patient app. Exercise each read through the workstation.
  const consent = seedQuery(`INSERT INTO public.consents
    (patient_id, grantee_type, grantee_user_id, scope, status, expires_at)
    SELECT :'id', 'provider', id, 'whole', 'active', now() + interval '1 hour'
    FROM auth.users WHERE email='doctor@wumihealth.dev' RETURNING id;`, { id });
  try {
    await page.reload();
    await expect(identity).toBeVisible();
  } finally {
    seedQuery("UPDATE public.consents SET status='inactive' WHERE id=:'consent';", { consent });
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: /record is not open/i })).toBeVisible();
  await expect(identity).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /recent results/i })).toHaveCount(0);
});
