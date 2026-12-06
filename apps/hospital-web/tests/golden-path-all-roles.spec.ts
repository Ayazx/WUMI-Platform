import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Golden path E2E across seven stages and six roles on one brand-new patient:
 * 1. Reception / Nurse (`nurse@wumihealth.dev`): register walk-in, book slot, mark arrived.
 * 2. Patient Bot (`@supabase/supabase-js`): sign up, claim with code, verify QR card_token, grant facility consent.
 * 3. Doctor (`doctor@wumihealth.dev`): QR lookup -> chart -> save encounter -> order lab -> prescribe -> sign & close.
 * 4. Lab Tech (`lab.tech@wumihealth.dev`): claim order -> enter 8 CBC results -> provisional check -> sign & release.
 * 5. Pharmacist (`pharmacist@wumihealth.dev`): claim patient's script -> handle any safety acks -> dispense.
 * 6. Clinic Admin / Billing (`clinic.admin@wumihealth.dev`): Bill from queue -> add line -> issue -> pay cash -> receipt -> /rails -> /operations.
 * 7. Patient Bot (Post-Visit Audit): verify api_get_my_record, api_get_my_timeline, and api_get_my_access_history.
 */


const PASSWORD = "Wumi@DevTest2026";
const DEV_CLINIC_ID = "00000000-0000-0000-0000-0000000000c1";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const raw = readFileSync(envPath, "utf8");
  const env: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

// Read only the unique synthetic recipient's confirmation from the local mail trap.
// Supabase can deliver a six-digit code or a tokenized verification URL.
async function confirmLocalSignup(client: SupabaseClient, email: string) {
  const inbox = new URL(process.env.WUMI_MAIL_URL ?? "http://127.0.0.1:64324");
  if (!["localhost", "127.0.0.1"].includes(inbox.hostname)) throw new Error("A local Mailpit URL is required.");
  const searchURL = new URL("/api/v1/search", inbox);
  searchURL.searchParams.set("query", "to:" + email);
  type MessageHeader = { ID: string; To: { Address: string }[] };
  let messageId = "";
  await expect.poll(async () => {
    const result = await fetch(searchURL);
    if (!result.ok) return false;
    const body = await result.json() as { messages: MessageHeader[] };
    messageId = body.messages.find((m) => m.To.some((to) => to.Address === email))?.ID ?? "";
    return Boolean(messageId);
  }, { timeout: 20_000, message: "Local patient signup confirmation must be delivered." }).toBe(true);
  const response = await fetch(new URL("/api/v1/message/" + messageId, inbox));
  expect(response.ok).toBe(true);
  const message = await response.json() as MessageHeader & { HTML: string; Text: string };
  expect(message.To.some((to) => to.Address === email)).toBe(true);
  const otp = message.HTML.match(/>\s*(\d{6})\s*<\//)?.[1] ?? message.Text.match(/\b(\d{6})\b/)?.[1];
  const link = [...message.HTML.matchAll(/href="([^"]+)"/gi)].map((match) => new URL(match[1].replaceAll("&amp;", "&")))
    .find((candidate) => ["127.0.0.1", "localhost"].includes(candidate.hostname)
      && candidate.pathname.endsWith("/auth/v1/verify") && candidate.searchParams.get("type") === "signup");
  const hash = link?.searchParams.get("token");
  if (!otp && !hash) throw new Error("The local confirmation email did not include a patient signup code.");
  const verified = await client.auth.verifyOtp(otp ? { type: "signup", email, token: otp } : { type: "signup", token_hash: hash! });
  expect(verified.error, "Patient must confirm their own signup through GoTrue.").toBeNull();
  expect(verified.data.session).not.toBeNull();
}

async function signIn(browser: Browser, email: string, baseURL: string) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" }).trim();
  await page.getByPlaceholder("000000").fill(code);
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return { page, context };
}

test.setTimeout(8 * 60_000);

test("golden path: six roles follow one new patient from arrival through post-visit audit", async ({
  browser, baseURL,
}) => {
  if (!baseURL) throw new Error("The shift simulation requires a configured Playwright baseURL.");
  const BASE = baseURL;
  const ts = Date.now();
  const rand7 = String(Math.floor(1_000_000 + Math.random() * 8_999_999));
  const cnic = `33200-${rand7}-8`;
  const givenName = "Ayesha";
  const familyName = `Golden${ts}`;
  const phone = `0300${rand7}`;
  const labLabel = "CBC panel";

  const contexts: BrowserContext[] = [];
  const track = <T extends { context: BrowserContext }>(session: T) => {
    contexts.push(session.context);
    return session;
  };

  const testDatabase = process.env.WUMI_TEST_DATABASE ?? "postgres";
  if (!/^(postgres|wumi_erp_[a-z0-9_]+|wumi_dental_release)$/.test(testDatabase)) {
    throw new Error("The shift simulation requires a local synthetic database.");
  }
  const psql = (statement: string) =>
    execFileSync(
      "docker",
      ["exec", "-i", process.env.WUMI_TEST_DB_CONTAINER ?? "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", testDatabase, "-q", "-t", "-A", "-c", statement],
      { encoding: "utf8" },
    ).trim();
  // Use the seeded published schedule even on a weekend or after clinic hours.
  // Keep the shared practitioner's real availability intact.
  const scheduleCandidates = psql(`SELECT d::date::text || '|' || a.practitioner_id::text
    FROM generate_series(
      (now() AT TIME ZONE 'Asia/Karachi')::date + 1,
      (now() AT TIME ZONE 'Asia/Karachi')::date + 14, interval '1 day'
    ) d JOIN public.practitioner_availability a ON a.weekday = EXTRACT(ISODOW FROM d)
    WHERE a.organization_id = '${DEV_CLINIC_ID}'
    GROUP BY d, a.practitioner_id ORDER BY d, a.practitioner_id`)
    .split("\n").filter(Boolean).map((row) => row.split("|"));
  expect(scheduleCandidates.length, "A seeded clinician must have a published weekday").toBeGreaterThan(0);

  try {
    // =========================================================================
    // STEP 1: Reception / Nurse Bot (nurse@wumihealth.dev)
    // =========================================================================
    const { page: nurse } = track(await signIn(browser, "nurse@wumihealth.dev", BASE));

    await nurse.goto(`${BASE}/reception/register`);
    await expect(nurse.getByRole("heading", { name: "Register patient" })).toBeVisible();

    await nurse.getByLabel(/Given name/i).fill(givenName);
    await nurse.getByLabel(/Family name/i).fill(familyName);
    await nurse.getByLabel(/CNIC/i).fill(cnic);
    await nurse.getByLabel(/Date of birth/i).fill("1992-05-14");
    await nurse.getByLabel(/Gender/i).selectOption("female");
    await nurse.getByLabel(/Phone/i).fill(phone);
    await nurse.getByRole("button", { name: /Register patient/i }).click();

    const regStatus = nurse.locator('[role="status"]', { hasText: "Patient registered." });
    await expect(regStatus).toBeVisible({ timeout: 15_000 });

    const regText = await regStatus.innerText();
    const appIdMatch = regText.match(/App ID:\s*(WMH-[0-9A-Z*~$=-]+)/i);
    expect(appIdMatch, "Expected App ID in the registration confirmation.").not.toBeNull();
    const appId = appIdMatch![1].trim();

    const claimCodeMatch = regText.match(/One-time claim code[^:]*:\s*([A-Za-z0-9-]+)/i);
    expect(claimCodeMatch, "Expected a one-time claim code in the registration confirmation.").not.toBeNull();
    const claimCode = claimCodeMatch![1].trim();

    const patientHref = await regStatus
      .getByRole("link", { name: /Open patient record/i })
      .getAttribute("href");
    expect(patientHref, "Expected Open patient record link").toMatch(/^\/patients\/[0-9a-f-]{36}$/i);
    const patientId = patientHref!.replace("/patients/", "");

    // Inspect published days before selecting a patient. Each navigation waits
    // for its own server-rendered day, rather than racing the previous POST.
    let openDay = false;
    for (const [date, practitioner] of scheduleCandidates) {
      const params = new URLSearchParams({ date, practitioner });
      await nurse.goto(`${BASE}/schedule?${params}`);
      const availability = nurse.getByRole("heading", { name: /^Open slots/ })
        .or(nurse.getByText(/^No published availability|^Choose a facility to see available times/)).first();
      await expect(availability).toBeVisible({ timeout: 15_000 });
      if ((await availability.innerText()).startsWith("Open slots")) {
        openDay = true;
        break;
      }
    }
    expect(openDay, "Seeded practitioner has no open slots within two weeks").toBe(true);
    await nurse.getByLabel("Patient CNIC or card").fill(cnic);
    await nurse.getByRole("button", { name: "Find available times" }).click();
    const openSlotButton = nurse.locator('details:has(input[name="patientId"]) > summary').first();
    await expect(openSlotButton, "Expected an existing slot to become bookable for the selected patient").toBeVisible({
      timeout: 20_000,
    });
    await openSlotButton.click();
    await nurse.getByRole("button", { name: "Book appointment" }).click();
    await expect(nurse).toHaveURL(/\/queue\?ok=booked/, { timeout: 15_000 });
    const bookedDate = new URL(nurse.url()).searchParams.get("date");

    // On /queue, find the new patient's row and click Arrive
    const nurseQueueRow = nurse.locator("tr", { has: nurse.locator(`a[href="/patients/${patientId}"]`) }).first();
    await expect(nurseQueueRow, "Expected newly booked patient on /queue").toBeVisible({ timeout: 15_000 });
    await nurseQueueRow.getByText("Verify and check in", { exact: true }).click();
    const checkInForm = nurseQueueRow.locator("form").filter({ has: nurse.getByRole("button", { name: "Check in", exact: true }) });
    const appointmentId = await checkInForm.locator('input[name="appointmentId"]').inputValue();
    await checkInForm.getByRole("checkbox", { name: /matched two approved patient identifiers/i }).check();
    await checkInForm.getByRole("button", { name: "Check in", exact: true }).click();

    await expect(nurseQueueRow.getByText(/In waiting room|arrived/i)).toBeVisible({ timeout: 15_000 });
    await expect(nurseQueueRow.getByRole("button", { name: "Open billing" })).toBeVisible();

    test.info().annotations.push({ type: "verified", description: "Registration, booking and check-in" });

    // =========================================================================
    // STEP 2: Patient Bot (@supabase/supabase-js)
    // =========================================================================
    const env = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ? { NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY }
      : loadEnvLocal();
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL missing from the test environment or .env.local").toBeTruthy();
    expect(supabaseAnonKey, "NEXT_PUBLIC_SUPABASE_ANON_KEY missing from the test environment or .env.local").toBeTruthy();

    const patientSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const patientEmail = `golden.patient.${ts}@example.test`;
    const { data: signUpData, error: signUpError } = await patientSupabase.auth.signUp({
      email: patientEmail,
      password: PASSWORD,
    });
    expect(signUpError, `Patient signUp failed: ${signUpError?.message}`).toBeNull();
    expect(signUpData.user, "Patient signUp did not return user").not.toBeNull();

    if (!signUpData.session) await confirmLocalSignup(patientSupabase, patientEmail);

    // Claim patient record with one-time claim code
    const { data: claimData, error: claimError } = await patientSupabase.rpc("api_claim_with_code", {
      p_patient_id: patientId,
      p_code: claimCode,
    });
    expect(claimError, `api_claim_with_code failed: ${claimError?.message}`).toBeNull();
    const claimStatus =
      typeof claimData === "object" && claimData !== null
        ? (claimData as Record<string, unknown>).status
        : claimData;
    expect(claimStatus).toBe("claimed");

    // Read QR health card token
    const { data: patientRow, error: patientRowError } = await patientSupabase
      .from("patients")
      .select("id, app_id, card_token")
      .eq("user_id", signUpData.user!.id)
      .single();
    expect(patientRowError, `Reading patient QR card failed: ${patientRowError?.message}`).toBeNull();
    expect(patientRow?.app_id).toBe(appId);
    expect(patientRow?.card_token, "Expected non-empty card_token").toBeTruthy();
    const cardToken = String(patientRow!.card_token);

    // Grant whole-chart facility consent to Wumi Dev Clinic
    const { data: consentId, error: consentError } = await patientSupabase.rpc("api_grant_consent", {
      p_patient_id: patientId,
      p_grantee_type: "facility",
      p_grantee_facility_id: DEV_CLINIC_ID,
      p_scope: "whole",
    });
    expect(consentError, `api_grant_consent failed: ${consentError?.message}`).toBeNull();
    const consentUuid =
      typeof consentId === "string"
        ? consentId
        : (consentId as Record<string, unknown> | null)?.id ?? consentId;
    expect(String(consentUuid)).toMatch(/^[0-9a-f-]{36}$/i);

    test.info().annotations.push({ type: "verified", description: "Patient signup, record claim, QR card and consent" });

    // =========================================================================
    // STEP 3: Doctor Bot (doctor@wumihealth.dev)
    // =========================================================================
    const { page: doctor } = track(await signIn(browser, "doctor@wumihealth.dev", BASE));

    // Lookup patient by QR card_token on /reception
    await doctor.goto(`${BASE}/reception`);
    await doctor.getByLabel("National ID (CNIC) or Wumi App ID").fill(cardToken);
    await doctor.getByRole("button", { name: "Find patient" }).click();

    const lookupRow = doctor.locator("tr", { hasText: appId });
    await expect(lookupRow, `Expected patient ${appId} via QR card lookup`).toBeVisible({ timeout: 15_000 });
    await expect(lookupRow.getByText("App active")).toBeVisible();
    await lookupRow.getByRole("link", { name: `${givenName} ${familyName}` }).click();
    await expect(doctor).toHaveURL(new RegExp(`/patients/${patientId}$`), { timeout: 15_000 });

    // Save encounter
    await doctor.getByPlaceholder("Reason for visit").fill("Persistent fatigue and dizziness");
    await doctor
      .getByPlaceholder("Clinical note")
      .fill("History of 2 weeks fatigue. Advice: hydrate well, return if symptoms worsen.");
    await doctor.getByPlaceholder("Assessment").fill("Rule out iron-deficiency anaemia");
    await doctor.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ }).click();
    await expect(doctor.getByRole("status").first()).toContainText("Encounter saved.", { timeout: 15_000 });

    // Order lab test
    await doctor.locator("summary").filter({ hasText: /^Lab order$/ }).click();
    await doctor.getByLabel("Lab test").selectOption("58410-2");
    await doctor.getByPlaceholder("Clinical reason").fill("Golden path anaemia workup");
    await doctor.getByRole("button", { name: "Send to lab" }).click();
    await expect(doctor.getByRole("status").first()).toContainText(/order/i, { timeout: 15_000 });

    // Prescribe medication
    await doctor.locator("summary").filter({ hasText: /^Prescription$/ }).click();
    await doctor.getByLabel("Medicine", { exact: true }).selectOption({ label: "Paracetamol 500mg tablet" });
    await doctor.getByLabel("Route of administration").fill("oral");
    await doctor.getByLabel("Amount per dose").fill("1");
    await doctor.getByLabel("Dose unit").selectOption("tablet");
    await doctor.getByLabel("Frequency").selectOption("OD");
    await doctor.getByLabel("Duration (days)").fill("7");
    await doctor.getByLabel("Dispense quantity").fill("7");
    await doctor
      .getByPlaceholder("Instructions (after meals…)")
      .fill("Take 1 tablet daily after breakfast for 14 days");
    await doctor.getByRole("button", { name: "Send prescription" }).click();
    await expect(doctor.getByRole("status").first()).toContainText(/prescription/i, { timeout: 15_000 });

    // Sign and close encounter — doctor must still retain chart access via facility consent
    await doctor.getByRole("button", { name: "Sign and close visit" }).click();
    await expect(doctor.getByRole("status").first()).toContainText("Encounter signed and closed.", {
      timeout: 15_000,
    });
    await expect(doctor.getByRole("heading", { name: `${givenName} ${familyName}` })).toBeVisible();
    await expect(doctor.getByText("This record is not open to you")).not.toBeVisible();

    test.info().annotations.push({ type: "verified", description: "Clinician chart lookup, encounter, lab, prescription and sign-off" });

    // =========================================================================
    // STEP 4: Lab Tech Bot (lab.tech@wumihealth.dev)
    // =========================================================================
    const { page: lab } = track(await signIn(browser, "lab.tech@wumihealth.dev", BASE));

    await lab.goto(`${BASE}/lab?view=claim`);
    const labRow = lab.getByRole("listitem").filter({ hasText: appId }).filter({ hasText: labLabel });
    await expect(labRow, `Expected lab order ${labLabel} in /lab inbox`).toBeVisible({ timeout: 15_000 });
    const orderId = await labRow.locator("input[name=orderId]").inputValue();
    await labRow.getByRole("button", { name: "Claim order" }).click();
    await expect(lab.getByRole("status").first()).toContainText(/claimed/i, { timeout: 15_000 });

    await lab.locator(`a[href="/lab/${orderId}"]`).click();
    for (const [code, value] of [
      ["718-7", "12.1"],
      ["4544-3", "37.5"],
      ["777-3", "240"],
      ["6690-2", "6.8"],
      ["789-8", "4.33"],
      ["787-2", "86.6"],
      ["785-6", "27.9"],
      ["786-4", "32.3"],
    ]) {
      await lab.getByLabel(`Value for ${code}`).fill(value);
    }
    await lab.getByRole("button", { name: "Save draft results" }).click();
    await expect(lab.getByRole("status").first()).toContainText("Saved 8 result", { timeout: 15_000 });
    await expect(lab.getByText(/Saved results are provisional\./i)).toBeVisible();

    await lab.getByRole("link", { name: "Review saved results" }).click();
    await lab.getByLabel("Password to sign the report").fill(PASSWORD);
    await lab.getByRole("button", { name: "Sign and release" }).click();
    await expect(lab.getByRole("status").first()).toContainText("Report released.", { timeout: 15_000 });
    await expect(lab.getByText(/Saved results are provisional\./i)).not.toBeVisible();

    test.info().annotations.push({ type: "verified", description: "Laboratory claim, draft and release" });

    // =========================================================================
    // STEP 5: Pharmacist Bot (pharmacist@wumihealth.dev)
    // =========================================================================
    const { page: pharmacy } = track(await signIn(browser, "pharmacist@wumihealth.dev", BASE));

    await pharmacy.goto(`${BASE}/pharmacy`);
    await expect(pharmacy.getByRole("heading", { name: "Pharmacy inbox" })).toBeVisible();

    const unclaimedScriptRow = pharmacy
      .locator("li", { hasText: appId })
      .filter({ has: pharmacy.getByRole("button", { name: "Claim prescription" }) })
      .first();
    await expect(unclaimedScriptRow, `Expected unclaimed prescription for ${appId}`).toBeVisible({
      timeout: 15_000,
    });
    await unclaimedScriptRow.getByRole("button", { name: "Claim prescription" }).click();
    await expect(pharmacy.getByRole("status").first()).toContainText(/claimed/i, { timeout: 15_000 });

    const claimedScriptRow = pharmacy
      .locator("li", { hasText: appId })
      .filter({ has: pharmacy.getByPlaceholder("password") })
      .first();
    await expect(claimedScriptRow, `Expected claimed dispense row for ${appId}`).toBeVisible({
      timeout: 15_000,
    });

    const formId = await claimedScriptRow.locator('form[id^="dispense-"]').getAttribute("id");
    expect(formId).toBeTruthy();
    await expect(pharmacy.locator(`select[form="${formId}"]`), "Synthetic first-line fixture has no safety overrides.").toHaveCount(0);

    if (!await claimedScriptRow.getByLabel("Dispense unit").inputValue()) await claimedScriptRow.getByLabel("Dispense unit").selectOption("tablet");
    await claimedScriptRow.getByPlaceholder("password").fill(PASSWORD);
    await claimedScriptRow.getByRole("button", { name: "Dispense" }).click();
    await expect(pharmacy.getByRole("status").first()).toContainText("Prescription dispensed.", { timeout: 15_000 });

    test.info().annotations.push({ type: "verified", description: "Pharmacy claim and dispense" });

    // =========================================================================
    // STEP 6: Clinic Admin / Billing Bot (clinic.admin@wumihealth.dev)
    // =========================================================================
    const { page: admin } = track(await signIn(browser, "clinic.admin@wumihealth.dev", BASE));

    await admin.goto(bookedDate ? `${BASE}/queue?date=${encodeURIComponent(bookedDate)}` : `${BASE}/queue`);
    const adminQueueRow = admin
      .locator("tr", { has: admin.locator(`a[href="/patients/${patientId}"]`) })
      .first();
    await expect(adminQueueRow, "Expected patient row on /queue for billing").toBeVisible({ timeout: 15_000 });
    await adminQueueRow.getByRole("button", { name: "Open billing" }).click();
    await expect(admin).toHaveURL(/\/billing\/[0-9a-f-]{36}/i, { timeout: 15_000 });

    const invoiceId = new URL(admin.url()).pathname.split("/").at(-1)!;

    // Add a service line
    await admin.getByLabel("Service").selectOption({ index: 0 });
    await admin.getByLabel("Quantity").fill("1");
    await admin.getByRole("button", { name: "Add line" }).click();
    await expect(admin.getByRole("status").first()).toContainText("Line added.", { timeout: 15_000 });

    // Issue invoice
    await admin.getByRole("button", { name: "Issue invoice" }).click();
    await expect(admin.getByRole("status").first()).toContainText(/Invoice issued/i, { timeout: 15_000 });

    // Record full payment in cash
    const amountInput = admin.getByLabel("Amount");
    const outstandingAmount = await amountInput.inputValue();
    expect(Number(outstandingAmount), "Expected positive outstanding invoice amount").toBeGreaterThan(0);
    await admin.getByLabel("Method").selectOption("cash");
    await admin.getByRole("button", { name: "Record payment" }).click();
    await expect(admin.getByRole("status").first()).toContainText("Payment recorded.", { timeout: 15_000 });
    await expect(admin.getByRole("heading", { level: 1 })).toContainText(/paid/i);

    // View Receipt
    await admin.getByRole("link", { name: /Receipt/i }).click();
    await expect(admin).toHaveURL(/\/billing\/[0-9a-f-]{36}\/receipt/i, { timeout: 15_000 });
    await expect(admin.getByRole("heading", { level: 1 })).toContainText(/Receipt/i);
    await expect(admin.getByText(appId)).toBeVisible();

    // Verify /rails and /operations
    await admin.goto(`${BASE}/rails`);
    await expect(admin.getByRole("heading", { name: "Payments & settlements" })).toBeVisible();

    await admin.goto(`${BASE}/operations`);
    await expect(admin.getByRole("heading", { name: "Operations" })).toBeVisible();
    await expect(admin.getByRole("heading", { name: /Writes are (open|stopped)/i })).toBeVisible();

    test.info().annotations.push({ type: "verified", description: "Clinic invoice, payment, receipt, ledger and operations" });

    // =========================================================================
    // STEP 7: Patient Bot (Post-Visit Audit Verification)
    // =========================================================================
    const refreshed = await patientSupabase.auth.refreshSession();
    expect(refreshed.error, "Patient session must refresh before reconciliation.").toBeNull();
    const { data: invoice, error: invoiceError } = await patientSupabase.rpc("api_get_invoice", { p_invoice_id: invoiceId });
    expect(invoiceError).toBeNull();
    expect(invoice).toMatchObject({ id: invoiceId, patient_id: patientId, appointment_id: appointmentId, status: "paid" });
    expect(Number(invoice.outstanding)).toBe(0);
    expect(invoice.payments).toHaveLength(1);
    expect(Number(invoice.payments[0].amount)).toBe(Number(outstandingAmount));

    const { data: myRecord, error: myRecordError } = await patientSupabase.rpc("api_get_my_record");
    expect(myRecordError, `api_get_my_record failed: ${myRecordError?.message}`).toBeNull();
    const recordObj = Array.isArray(myRecord) ? myRecord[0] : myRecord;
    expect((recordObj as Record<string, unknown> | null)?.app_id).toBe(appId);

    const { data: myTimeline, error: myTimelineError } = await patientSupabase.rpc("api_get_my_timeline");
    expect(myTimelineError, `api_get_my_timeline failed: ${myTimelineError?.message}`).toBeNull();
    const timelineEntries = Array.isArray(myTimeline)
      ? myTimeline
      : ((myTimeline as Record<string, unknown> | null)?.entries as unknown[]) ??
        ((myTimeline as Record<string, unknown> | null)?.items as unknown[]) ??
        [];
    const timelineTypes = new Set(
      timelineEntries.map((entry) => {
        const e = entry as Record<string, unknown>;
        return String(e.entry_type ?? e.resource_type ?? e.type ?? e.kind ?? "").toLowerCase();
      }),
    );
    expect(
      timelineTypes.has("encounter"),
      `Expected 'encounter' in timeline, got: ${JSON.stringify([...timelineTypes])}`,
    ).toBe(true);
    expect(
      timelineTypes.has("diagnostic_report") || timelineTypes.has("observation"),
      `Expected 'diagnostic_report' or 'observation' in timeline, got: ${JSON.stringify([...timelineTypes])}`,
    ).toBe(true);
    expect(
      timelineTypes.has("medication_request"),
      `Expected 'medication_request' in timeline, got: ${JSON.stringify([...timelineTypes])}`,
    ).toBe(true);
    expect(
      timelineTypes.has("medication_dispense"),
      `Expected 'medication_dispense' in timeline, got: ${JSON.stringify([...timelineTypes])}`,
    ).toBe(true);

    const { data: myAudit, error: myAuditError } = await patientSupabase.rpc("api_get_my_access_history");
    expect(myAuditError, `api_get_my_access_history failed: ${myAuditError?.message}`).toBeNull();
    const auditEntries = Array.isArray(myAudit)
      ? myAudit
      : ((myAudit as Record<string, unknown> | null)?.entries as unknown[]) ??
        ((myAudit as Record<string, unknown> | null)?.items as unknown[]) ??
        [];
    expect(auditEntries.length, "Expected non-empty access history audit trail").toBeGreaterThan(0);
    const distinctActors = new Set(
      auditEntries
        .map((entry) => {
          const e = entry as Record<string, unknown>;
          return String(e.actor_id ?? e.actor_user_id ?? e.actor_name ?? e.actor_role ?? e.actor ?? "");
        })
        .filter(Boolean),
    );
    expect(
      distinctActors.size,
      `Expected cross-actor audit trail, got actors: ${JSON.stringify([...distinctActors])}`,
    ).toBeGreaterThanOrEqual(2);
    test.info().annotations.push({ type: "verified", description: "Patient longitudinal record and access-history reconciliation" });
  } finally {
    await Promise.all(contexts.map((c) => c.close().catch(() => undefined)));
  }
});
