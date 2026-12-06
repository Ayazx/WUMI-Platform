import { testOrigin } from "./support/local-server";
import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { seedQuery } from "./support/seed";

/**
 * The write path, end to end, as three humans would do it.
 *
 * This exists because two screens shipped dead: Sign-and-release posted a note
 * where the RPC wanted a step-up password, and Dispense read a table RLS refuses
 * to a pharmacist. Lint, build, 1255 database assertions and an axe gate all
 * passed over both. Only a click found them.
 *
 * Each test signs in for real (password + TOTP) and drives its own fixtures, so it
 * never depends on a row another test consumed. It does depend on the SEEDED open
 * encounter: access to a chart comes from an open treatment relationship, so with
 * every visit signed the patient record is deliberately unreadable. The demo
 * walkthrough signs that encounter, so run this suite before the demo or reset.
 */

const BASE = testOrigin;
const PATIENT = "e0000000-0000-0000-0000-0000000000d1";
const PASSWORD = "Wumi@DevTest2026";

async function signIn(browser: Browser, email: string) {
  // A context created by hand still inherits the project's storageState, so it
  // would arrive already signed in as doctor and /login would bounce to /. Start empty.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return page;
}

/**
 * Opens the seeded patient, failing fast if the open encounter is gone. Without this
 * the suite times out for two minutes on a control that will never appear, which
 * reads like a broken screen instead of a used-up database.
 */
async function openChart(page: Awaited<ReturnType<typeof signIn>>) {
  await page.goto(`${BASE}/patients/${PATIENT}`);
  await expect(
    page.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ }),
    "No open encounter for the seeded patient — the database has been used for a demo. Run `npx supabase db reset`.",
  ).toBeVisible({ timeout: 15_000 });
}

test.setTimeout(120_000);

test("a clinician orders, the lab results and releases, the result is final", async ({ browser }) => {
  const reason = `E2E fatigue workup ${Date.now()}`;

  const doctor = await signIn(browser, "doctor@wumihealth.dev");
  await openChart(doctor);
  await doctor.locator("summary").filter({ hasText: /^Lab order$/ }).click();
  await doctor.getByLabel("Lab test").selectOption("58410-2");
  await doctor.getByPlaceholder("Clinical reason").fill(reason);
  await doctor.getByRole("button", { name: "Send to lab" }).click();
  await expect(doctor.getByRole("status").filter({ hasText: /Test ordered/i })).toBeVisible({ timeout: 30_000 });

  const orderId = seedQuery(
    "SELECT id FROM public.service_requests WHERE patient_id = :'patient' AND code_code = '58410-2' AND authz.decrypt_phi(reason_narrative_cipher) = :'reason';",
    { patient: PATIENT, reason },
  );
  expect(orderId).toMatch(/^[a-f0-9-]{36}$/i);
  const lab = await signIn(browser, "lab.tech@wumihealth.dev");
  await lab.goto(`${BASE}/lab?view=claim`);
  const row = lab.getByRole("listitem").filter({ has: lab.locator(`input[name=orderId][value="${orderId}"]`) });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Claim order" }).click();
  await expect(lab.getByRole("status")).toContainText(/claimed/i);

  // The claim turns the row's Accept into the only route into result entry.
  await lab.locator(`a[href="/lab/${orderId}"]`).click();
  await expect(lab.getByRole("heading", { name: "CBC panel", exact: false })).toBeVisible();

  for (const [code, value] of [["718-7", "13.2"], ["4544-3", "40.1"], ["777-3", "250"], ["6690-2", "7.4"]]) {
    await lab.getByLabel(`Value for ${code}`).fill(value);
  }
  await lab.getByRole("button", { name: "Save draft results" }).click();
  await expect(lab.getByRole("status")).toContainText("Saved 4 result");
  // G-10: a saved result is still provisional until a clinician signs it.
  await expect(lab.getByText(/Saved results are provisional\./i)).toBeVisible();

  await lab.getByRole("link", { name: "Review saved results" }).click();
  await expect(lab.getByText(/required measurements missing/i)).toBeVisible();
  await expect(lab.getByRole("button", { name: "Sign and release" })).toHaveCount(0);
  await lab.getByRole("link", { name: "Return to result entry" }).click();
  for (const [code, value] of [["789-8", "4.55"], ["787-2", "88.1"], ["785-6", "29.0"], ["786-4", "32.9"]]) {
    await lab.getByLabel(`Value for ${code}`).fill(value);
  }
  await lab.getByRole("button", { name: "Save draft results" }).click();
  await expect(lab.getByRole("status")).toContainText("Saved 4 result");

  // Signing is a step-up: the RPC refuses without a freshly verified password.
  await lab.getByRole("link", { name: "Review saved results" }).click();
  const release = lab.locator("form").filter({ has: lab.getByRole("button", { name: "Sign and release" }) });
  const reportId = await release.locator('input[name="reportId"]').inputValue();
  await lab.getByLabel("Password to sign the report").fill(PASSWORD);
  await lab.getByRole("button", { name: "Sign and release" }).click();
  await expect(lab.getByRole("status")).toContainText("Report released.");
  await expect(lab.getByText(/Saved results are provisional\./i)).not.toBeVisible();
  expect(seedQuery("SELECT status FROM public.diagnostic_reports WHERE id=:'id';", { id: reportId })).toBe("final");

  // The release is visible where it matters: the ordering clinician's RECENT RESULTS. This is the
  // G-80 rule — the provider who placed the order reads its result without a separate labs grant.
  await openChart(doctor);
  await doctor.getByRole("tab", { name: "History" }).click();
  const results = doctor.getByRole("region", { name: /^Recent results/ });
  await expect(results.getByText("CBC panel", { exact: true }).first()).toBeVisible();
});

test("a pharmacist claims a prescription and dispenses it", async ({ browser }) => {
  // Identify the exact order created during this case before touching the pharmacy queue.
  const started = seedQuery("SELECT clock_timestamp();");
  const doctor = await signIn(browser, "doctor@wumihealth.dev");
  await openChart(doctor);
  await doctor.locator("summary").filter({ hasText: /^Prescription$/ }).click();
  await doctor.getByLabel("Medicine", { exact: true }).selectOption({ label: "Paracetamol 500mg tablet" });
  await doctor.getByLabel("Route of administration").fill("oral");
  await doctor.getByLabel("Amount per dose").fill("1");
  await doctor.getByLabel("Dose unit").selectOption("tablet");
  await doctor.getByLabel("Frequency").selectOption("OD");
  await doctor.getByLabel("Duration (days)").fill("7");
  await doctor.getByLabel("Dispense quantity").fill("7");
  await doctor.getByRole("button", { name: "Send prescription" }).click();
  await expect(doctor.getByRole("status").filter({ hasText: /Prescription written/i })).toBeVisible({ timeout: 30_000 });

  const pharmacy = await signIn(browser, "pharmacist@wumihealth.dev");
  await pharmacy.goto(`${BASE}/pharmacy`);
  await expect(pharmacy.getByRole("heading", { name: "Pharmacy inbox" })).toBeVisible();

  const requestId = seedQuery(
    "SELECT id FROM public.medication_requests WHERE patient_id=:'patient' AND medication_code_code='PARA-500' AND created_at>=:'started'::timestamptz;",
    { patient: PATIENT, started },
  );
  expect(requestId).toMatch(/^[a-f0-9-]{36}$/i);
  const row = pharmacy.getByRole("listitem").filter({
    has: pharmacy.locator(`input[name="requestId"][value="${requestId}"]`),
  });
  await row.getByRole("button", { name: "Claim prescription" }).click();
  await expect(pharmacy.getByRole("status").filter({ hasText: /claimed/i })).toBeVisible();
  const claimed = pharmacy.getByRole("listitem").filter({ has: pharmacy.locator(`form[id="dispense-${requestId}"]`) });
  await expect(claimed).toBeVisible();

  // A gating interaction must be acknowledged per finding, or the server refuses the dispense.
  // Each finding's select is bound to its prescription's dispense form.
  const formId = await claimed.locator('form[id^="dispense-"]').getAttribute("id");
  const acks = pharmacy.locator(`select[form="${formId}"]`);
  for (let i = 0; i < (await acks.count()); i++) {
    await acks.nth(i).selectOption({ index: 1 });
  }

  if (!await claimed.getByLabel("Dispense unit").inputValue()) await claimed.getByLabel("Dispense unit").selectOption("tablet");
  await claimed.getByPlaceholder("password").fill(PASSWORD);
  await claimed.getByRole("button", { name: "Dispense" }).click();
  await expect(pharmacy.getByRole("status")).toContainText(/dispensed/i);

  await expect(claimed).toHaveCount(0, { timeout: 30_000 });
  expect(seedQuery("SELECT count(*) FROM public.medication_dispenses WHERE medication_request_id=:'id';", { id: requestId })).toBe("1");
});

test("a colleague's stale save is refused, not silently applied", async ({ browser }) => {
  // Two sessions on the same draft, both loaded before either writes. This is the real shape of the
  // bug G-65 describes: not a double-click, two people.
  const first = await signIn(browser, "doctor@wumihealth.dev");
  const second = await signIn(browser, "doctor@wumihealth.dev");

  await openChart(first);
  await openChart(second);

  await first.getByPlaceholder("Reason for visit").fill("First clinician's note");
  await first.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ }).click();
  await expect(first.getByRole("status").filter({ hasText: /Encounter saved/i })).toBeVisible({ timeout: 30_000 });

  // The second page still holds the version it read before that save.
  await second.getByPlaceholder("Reason for visit").fill("Second clinician's note");
  await second.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ }).click();
  await expect(second.getByRole("status").filter({ hasText: /colleague saved/i })).toBeVisible({ timeout: 30_000 });
});
