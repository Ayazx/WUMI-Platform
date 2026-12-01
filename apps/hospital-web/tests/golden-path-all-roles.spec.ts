import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Golden Path Multi-Role E2E Test (all 7 roles passing the baton on one brand-new patient):
 * 1. Reception / Nurse (`nurse@wumihealth.dev`): register walk-in, book slot, mark arrived.
 * 2. Patient Bot (`@supabase/supabase-js`): sign up, claim with code, verify QR card_token, grant facility consent.
 * 3. Doctor (`doctor@wumihealth.dev`): QR lookup -> chart -> save encounter -> order lab -> prescribe -> sign & close.
 * 4. Lab Tech (`lab.tech@wumihealth.dev`): claim order -> enter 4 CBC results -> provisional check -> sign & release.
 * 5. Pharmacist (`pharmacist@wumihealth.dev`): claim patient's script -> handle any safety acks -> dispense.
 * 6. Clinic Admin / Billing (`clinic.admin@wumihealth.dev`): Bill from queue -> add line -> issue -> pay cash -> receipt -> /rails -> /operations.
 * 7. Patient Bot (Post-Visit Audit): verify api_get_my_record, api_get_my_timeline, and api_get_my_access_history.
 */

const BASE = "http://127.0.0.1:3100";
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

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" }).trim();
  await page.getByPlaceholder("000000").fill(code);
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return { page, context };
}

test.setTimeout(180_000);

test("golden path: all 7 roles pass the baton on one brand-new patient from arrival to post-visit audit", async ({
  browser,
}) => {
  const ts = Date.now();
  const rand7 = String(Math.floor(1_000_000 + Math.random() * 8_999_999));
  const cnic = `33200-${rand7}-8`;
  const givenName = "Ayesha";
  const familyName = `Golden${ts}`;
  const phone = `0300${rand7}`;
  const labLabel = `CBC Golden ${ts}`;

  const contexts: BrowserContext[] = [];
  const track = <T extends { context: BrowserContext }>(session: T) => {
    contexts.push(session.context);
    return session;
  };

  // Late-evening runs exhaust today's seeded grid (ends 20:00). Extend today's evening block so a
  // slot is always bookable, and restore it afterwards.
  const psql = (statement: string) =>
    execFileSync(
      "docker",
      ["exec", "-i", "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", "postgres", "-q", "-t", "-A", "-c", statement],
      { encoding: "utf8" },
    ).trim();
  const extendedIds = psql(
    "UPDATE public.practitioner_availability SET ends_at_local = '23:59:00' " +
      "WHERE organization_id = '00000000-0000-0000-0000-0000000000c1' " +
      "AND weekday = EXTRACT(ISODOW FROM (now() AT TIME ZONE 'Asia/Karachi'))::int " +
      "AND ends_at_local = '20:00:00' RETURNING id::text;",
  )
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));

  try {
    // =========================================================================
    // STEP 1: Reception / Nurse Bot (nurse@wumihealth.dev)
    // =========================================================================
    const { page: nurse } = track(await signIn(browser, "nurse@wumihealth.dev"));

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
    expect(appIdMatch, `Expected App ID in status banner: ${regText}`).not.toBeNull();
    const appId = appIdMatch![1].trim();

    const claimCodeMatch = regText.match(/One-time claim code[^:]*:\s*([A-Za-z0-9-]+)/i);
    expect(claimCodeMatch, `Expected claim code in status banner: ${regText}`).not.toBeNull();
    const claimCode = claimCodeMatch![1].trim();

    const patientHref = await regStatus
      .getByRole("link", { name: /Open patient record/i })
      .getAttribute("href");
    expect(patientHref, "Expected Open patient record link").toMatch(/^\/patients\/[0-9a-f-]{36}$/i);
    const patientId = patientHref!.replace("/patients/", "");

    // Book an open slot on /schedule (advance date if after clinic hours or weekend)
    await nurse.goto(`${BASE}/schedule`);
    await nurse.getByLabel("Patient CNIC or card").fill(cnic);
    await nurse.getByRole("button", { name: "Find" }).click();

    const openSlotButton = nurse
      .locator('form:has(input[name="patientId"]) button')
      .filter({ hasText: /\d{2}:\d{2}–\d{2}:\d{2}/ })
      .first();

    for (let offset = 1; offset <= 4; offset += 1) {
      if (await openSlotButton.isVisible().catch(() => false)) break;
      const baseDate = await nurse.getByLabel("Date").inputValue();
      const nextDate = new Date(`${baseDate}T12:00:00Z`);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      const isoDate = nextDate.toISOString().slice(0, 10);
      await nurse.getByLabel("Patient CNIC or card").fill(cnic);
      await nurse.getByLabel("Date").fill(isoDate);
      await nurse.getByRole("button", { name: "Find" }).click();
      await nurse.waitForLoadState("networkidle");
    }

    await expect(openSlotButton, "Expected at least one open slot to book on /schedule").toBeVisible({
      timeout: 15_000,
    });
    await openSlotButton.click();
    await expect(nurse).toHaveURL(/\/queue\?ok=booked/, { timeout: 15_000 });
    const bookedDate = new URL(nurse.url()).searchParams.get("date");

    // On /queue, find the new patient's row and click Arrive
    const nurseQueueRow = nurse.locator("tr", { has: nurse.locator(`a[href="/patients/${patientId}"]`) }).first();
    await expect(nurseQueueRow, "Expected newly booked patient on /queue").toBeVisible({ timeout: 15_000 });
    await nurseQueueRow.getByRole("button", { name: "Arrive" }).click();

    await expect(nurseQueueRow.getByText(/In waiting room|arrived/i)).toBeVisible({ timeout: 15_000 });
    await expect(nurseQueueRow.getByRole("button", { name: "Bill" })).toBeVisible();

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

    const patientEmail = `golden.patient.${ts}@wumihealth.dev`;
    const { data: signUpData, error: signUpError } = await patientSupabase.auth.signUp({
      email: patientEmail,
      password: PASSWORD,
    });
    expect(signUpError, `Patient signUp failed: ${signUpError?.message}`).toBeNull();
    expect(signUpData.user, "Patient signUp did not return user").not.toBeNull();

    // If local GoTrue requires email confirmation, confirm the test user and sign in.
    if (!signUpData.session) {
      execFileSync(
        "docker",
        [
          "exec",
          "-i",
          "supabase_db_wumi-health",
          "psql",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-q",
          "-c",
          `update auth.users set email_confirmed_at = now() where id = '${signUpData.user!.id}'`,
        ],
        { encoding: "utf8" },
      );
      const { data: signInData, error: signInError } = await patientSupabase.auth.signInWithPassword({
        email: patientEmail,
        password: PASSWORD,
      });
      expect(signInError, `Patient signInWithPassword failed: ${signInError?.message}`).toBeNull();
      expect(signInData.session, "Patient signInWithPassword did not return session").not.toBeNull();
    }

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

    // =========================================================================
    // STEP 3: Doctor Bot (doctor@wumihealth.dev)
    // =========================================================================
    const { page: doctor } = track(await signIn(browser, "doctor@wumihealth.dev"));

    // Lookup patient by QR card_token on /reception
    await doctor.goto(`${BASE}/reception`);
    await doctor.getByLabel("CNIC or card").fill(cardToken);
    await doctor.getByRole("button", { name: "Search" }).click();

    const lookupRow = doctor.locator("tr", { hasText: appId });
    await expect(lookupRow, `Expected patient ${appId} via QR card lookup`).toBeVisible({ timeout: 15_000 });
    await expect(lookupRow.getByText("App active")).toBeVisible();
    await lookupRow.getByRole("link", { name: appId }).click();
    await expect(doctor).toHaveURL(new RegExp(`/patients/${patientId}$`), { timeout: 15_000 });

    // Save encounter
    await doctor.getByPlaceholder("Reason for visit").fill("Persistent fatigue and dizziness");
    await doctor
      .getByPlaceholder("Clinical note")
      .fill("History of 2 weeks fatigue. Advice: hydrate well, return if symptoms worsen.");
    await doctor.getByPlaceholder("Assessment").fill("Rule out iron-deficiency anaemia");
    await doctor.getByRole("button", { name: "Save encounter" }).click();
    await expect(doctor.getByRole("status").first()).toContainText("Encounter saved.", { timeout: 15_000 });

    // Order lab test
    await doctor.getByLabel("Diagnosis code").selectOption("58410-2");
    await doctor.getByPlaceholder("Test name").fill(labLabel);
    await doctor.getByPlaceholder("Clinical reason").fill("Golden path anaemia workup");
    await doctor.getByRole("button", { name: "Send to lab" }).click();
    await expect(doctor.getByRole("status").first()).toContainText(/order/i, { timeout: 15_000 });

    // Prescribe medication
    await doctor.getByLabel("Medication").selectOption({ index: 0 });
    await doctor
      .getByPlaceholder("Instructions (after meals…)")
      .fill("Take 1 tablet daily after breakfast for 14 days");
    await doctor.getByRole("button", { name: "Prescribe" }).click();
    await expect(doctor.getByRole("status").first()).toContainText(/prescription/i, { timeout: 15_000 });

    // Sign and close encounter — doctor must still retain chart access via facility consent
    await doctor.getByRole("button", { name: "Sign and close encounter" }).click();
    await expect(doctor.getByRole("status").first()).toContainText("Encounter signed and closed.", {
      timeout: 15_000,
    });
    await expect(doctor.getByRole("heading", { name: `${givenName} ${familyName}` })).toBeVisible();
    await expect(doctor.getByText("This record is not open to you")).not.toBeVisible();

    // =========================================================================
    // STEP 4: Lab Tech Bot (lab.tech@wumihealth.dev)
    // =========================================================================
    const { page: lab } = track(await signIn(browser, "lab.tech@wumihealth.dev"));

    await lab.goto(`${BASE}/lab`);
    const labRow = lab.locator("tr", { hasText: labLabel });
    await expect(labRow, `Expected lab order ${labLabel} in /lab inbox`).toBeVisible({ timeout: 15_000 });
    await labRow.getByRole("button", { name: "Accept" }).click();
    await expect(lab.getByRole("status").first()).toContainText(/claimed/i, { timeout: 15_000 });

    await lab.locator("tr", { hasText: labLabel }).getByRole("link", { name: "Enter results" }).click();
    for (const [code, value] of [
      ["718-7", "12.1"],
      ["4544-3", "37.5"],
      ["777-3", "240"],
      ["6690-2", "6.8"],
    ]) {
      await lab.getByLabel(`Value for ${code}`).fill(value);
    }
    await lab.getByRole("button", { name: "Save results" }).click();
    await expect(lab.getByRole("status").first()).toContainText("Saved 4 result", { timeout: 15_000 });
    await expect(lab.getByText(/Provisional — saved, not yet released/i)).toBeVisible();

    await lab.getByLabel("Password to sign the report").fill(PASSWORD);
    await lab.getByRole("button", { name: "Sign and release" }).click();
    await expect(lab.getByRole("status").first()).toContainText("Report released.", { timeout: 15_000 });
    await expect(lab.getByText(/Provisional — saved, not yet released/i)).not.toBeVisible();

    // =========================================================================
    // STEP 5: Pharmacist Bot (pharmacist@wumihealth.dev)
    // =========================================================================
    const { page: pharmacy } = track(await signIn(browser, "pharmacist@wumihealth.dev"));

    await pharmacy.goto(`${BASE}/pharmacy`);
    await expect(pharmacy.getByRole("heading", { name: "Pharmacy inbox" })).toBeVisible();

    const unclaimedScriptRow = pharmacy
      .locator("tr", { hasText: appId })
      .filter({ has: pharmacy.getByRole("button", { name: "Accept" }) })
      .first();
    await expect(unclaimedScriptRow, `Expected unclaimed prescription for ${appId}`).toBeVisible({
      timeout: 15_000,
    });
    await unclaimedScriptRow.getByRole("button", { name: "Accept" }).click();
    await expect(pharmacy.getByRole("status").first()).toContainText(/claimed/i, { timeout: 15_000 });

    const claimedScriptRow = pharmacy
      .locator("tr", { hasText: appId })
      .filter({ has: pharmacy.getByPlaceholder("password") })
      .first();
    await expect(claimedScriptRow, `Expected claimed dispense row for ${appId}`).toBeVisible({
      timeout: 15_000,
    });

    const formId = await claimedScriptRow.locator("form").getAttribute("id");
    if (formId) {
      const acks = pharmacy.locator(`select[form="${formId}"]`);
      const ackCount = await acks.count();
      for (let i = 0; i < ackCount; i++) {
        await acks.nth(i).selectOption({ index: 1 });
      }
    }

    await claimedScriptRow.getByPlaceholder("password").fill(PASSWORD);
    await claimedScriptRow.getByRole("button", { name: "Dispense" }).click();
    await expect(pharmacy.getByRole("status").first()).toContainText("Dispensed.", { timeout: 15_000 });

    // =========================================================================
    // STEP 6: Clinic Admin / Billing Bot (clinic.admin@wumihealth.dev)
    // =========================================================================
    const { page: admin } = track(await signIn(browser, "clinic.admin@wumihealth.dev"));

    await admin.goto(bookedDate ? `${BASE}/queue?date=${encodeURIComponent(bookedDate)}` : `${BASE}/queue`);
    const adminQueueRow = admin
      .locator("tr", { has: admin.locator(`a[href="/patients/${patientId}"]`) })
      .first();
    await expect(adminQueueRow, "Expected patient row on /queue for billing").toBeVisible({ timeout: 15_000 });
    await adminQueueRow.getByRole("button", { name: "Bill" }).click();
    await expect(admin).toHaveURL(/\/billing\/[0-9a-f-]{36}/i, { timeout: 15_000 });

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
    await expect(admin.getByRole("heading", { name: "Rails ledger" })).toBeVisible();

    await admin.goto(`${BASE}/operations`);
    await expect(admin.getByRole("heading", { name: "Operations" })).toBeVisible();
    await expect(admin.getByRole("heading", { name: /Writes are (open|stopped)/i })).toBeVisible();

    // =========================================================================
    // STEP 7: Patient Bot (Post-Visit Audit Verification)
    // =========================================================================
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
  } finally {
    if (extendedIds.length) {
      try {
        psql(
          `UPDATE public.practitioner_availability SET ends_at_local = '20:00:00' WHERE id IN (${extendedIds
            .map((id) => `'${id}'`)
            .join(",")});`,
        );
      } catch {
        // best-effort restore
      }
    }
    await Promise.all(contexts.map((c) => c.close().catch(() => undefined)));
  }
});
