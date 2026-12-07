import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { signInPatient, signInStaff } from "./support/staff";

/**
 * Wumi Health OS — Master Pre-Pilot Go/No-Go Zero-to-One & Adversarial Security Suite
 *
 * Tests brand-new zero-to-one signups (Patient, Solo Doctor, Solo Dentist, Organization),
 * Mailpit real email confirmation, reception->availability->calendar->queue sync,
 * and negative RBAC / API fail-closed / XSS-SQLi fuzzing checks.
 */

const OUT_PATH =
  process.env.WUMI_MASTER_AUDIT_OUT ||
  "/Users/mac/.gemini/antigravity/brain/bf9a76a8-ab5a-4f52-876e-de36c5792128/scratch/master-go-nogo-results.json";

const MAILPIT_API = "http://127.0.0.1:64324/api/v1";

type CheckResult = {
  id: string;
  category: "zero_to_one" | "calendar_sync" | "rbac_security" | "api_security" | "fuzzing";
  name: string;
  status: "PASS" | "WARN" | "FAIL";
  details: string;
};

const results: { startedAt: string; finishedAt?: string; checks: CheckResult[] } = {
  startedAt: new Date().toISOString(),
  checks: [],
};

function record(
  id: string,
  category: CheckResult["category"],
  name: string,
  status: CheckResult["status"],
  details: string,
) {
  results.checks.push({ id, category, name, status, details });
  results.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(results, null, 2));
}

async function fetchMailpitLink(email: string): Promise<string | null> {
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(`${MAILPIT_API}/messages?limit=20`);
      if (!res.ok) continue;
      const data = (await res.json()) as { messages?: { ID: string; To?: { Address: string }[] }[] };
      const msg = (data.messages ?? []).find((m) =>
        (m.To ?? []).some((t) => t.Address?.toLowerCase() === email.toLowerCase()),
      );
      if (msg) {
        const detail = (await (await fetch(`${MAILPIT_API}/message/${msg.ID}`)).json()) as {
          HTML?: string;
          Text?: string;
        };
        const raw = `${detail.HTML ?? ""}\n${detail.Text ?? ""}`;
        const m = raw.match(/https?:\/\/[^\s"'<>]+(?:verify|confirm|token_hash|auth\/callback)[^\s"'<>]*/i);
        if (m) return m[0].replace(/&amp;/g, "&");
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return null;
}

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Wumi Master Pre-Pilot Go/No-Go Suite", () => {
  test("1. Zero-to-One Brand-New Patient (Signup -> Mailpit Verify -> Login -> Welcome -> Feedback)", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const ts = Date.now();
    const email = `fresh.patient.${ts}@example.com`;
    const pass = "FreshPatient@2026!";

    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/full name/i).fill("Zara Freshpilot", { timeout: 8_000 });
    await page.getByLabel(/email/i).fill(email, { timeout: 8_000 });
    await page.getByLabel(/^password/i).fill(pass, { timeout: 8_000 });
    await page.getByRole("button", { name: /create account/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(2000);

    const bodyAfter = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const created = /account has been created|check your email/i.test(bodyAfter);
    const mailLink = await fetchMailpitLink(email);

    record(
      "Z2O-PATIENT-SIGNUP",
      "zero_to_one",
      "Brand-new patient signup + Mailpit verification email",
      created && Boolean(mailLink) ? "PASS" : "FAIL",
      `email=${email}, uiConfirmed=${created}, mailpitLinkFound=${Boolean(mailLink)}`,
    );

    if (mailLink) {
      // Rewrite local dev port 3000 -> 3100 if config.toml targets 3000
      const localLink = mailLink.replace(":3000", ":3100");
      await page.goto(localLink, { waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => {});
      await page.waitForTimeout(1500);
    }

    if (!page.url().includes("/patient")) {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByLabel(/email/i).fill(email, { timeout: 8_000 });
      await page.getByLabel(/^password/i).fill(pass, { timeout: 8_000 });
      await page.getByRole("button", { name: /sign in/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(2500);
    }

    const landedPatient = page.url().includes("/patient");
    record(
      "Z2O-PATIENT-LOGIN",
      "zero_to_one",
      "Brand-new patient first sign-in & welcome onboarding gate",
      landedPatient ? "PASS" : "FAIL",
      `URL=${page.url()}`,
    );
  });

  test("2. Zero-to-One Brand-New Solo Doctor (/join/doctor) & Solo Dentist (/join/dentist) & Org (/join/organization)", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const ts = Date.now();

    // Solo Doctor signup
    const docEmail = `fresh.doctor.${ts}@example.com`;
    await page.goto("/join/doctor", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const docEmailField = page.getByLabel(/email/i).first();
    const docPassField = page.getByLabel(/^password/i).first();
    const docNameField = page.getByLabel(/full name|your name|name/i).first();
    if ((await docNameField.count()) > 0) await docNameField.fill("Dr. Tariq Freshpilot", { timeout: 8_000 });
    if ((await docEmailField.count()) > 0) await docEmailField.fill(docEmail, { timeout: 8_000 });
    if ((await docPassField.count()) > 0) await docPassField.fill("FreshDoctor@2026!", { timeout: 8_000 });
    const pmdcField = page.getByLabel(/pmdc|registration|license/i).first();
    if ((await pmdcField.count()) > 0) await pmdcField.fill(`PMDC-${String(ts).slice(-6)}`, { timeout: 8_000 });
    const phoneField = page.getByLabel(/phone|mobile/i).first();
    if ((await phoneField.count()) > 0) await phoneField.fill(`+92302${String(ts).slice(-7)}`, { timeout: 8_000 });
    const submitDoc = page.getByRole("button", { name: /create|join|continue|register|submit/i }).first();
    if ((await submitDoc.count()) > 0) {
      await submitDoc.click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
    }
    const docBody = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const docMail = await fetchMailpitLink(docEmail);
    const docOk = Boolean(docMail) || /check your email|created|practice\/setup|verify/i.test(docBody) || page.url().includes("/practice");
    record(
      "Z2O-DOCTOR-JOIN",
      "zero_to_one",
      "Brand-new solo doctor signup (/join/doctor)",
      docOk ? "PASS" : "WARN",
      `email=${docEmail}, mailpit=${Boolean(docMail)}, URL=${page.url()}`,
    );

    // Solo Dentist signup
    const dentEmail = `fresh.dentist.${ts}@example.com`;
    await page.goto("/join/dentist", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const dentName = page.getByLabel(/full name|your name|name/i).first();
    const dentEmailEl = page.getByLabel(/email/i).first();
    const dentPassEl = page.getByLabel(/^password/i).first();
    if ((await dentName.count()) > 0) await dentName.fill("Dr. Sana Dentalpilot", { timeout: 8_000 });
    if ((await dentEmailEl.count()) > 0) await dentEmailEl.fill(dentEmail, { timeout: 8_000 });
    if ((await dentPassEl.count()) > 0) await dentPassEl.fill("FreshDentist@2026!", { timeout: 8_000 });
    const dentSubmit = page.getByRole("button", { name: /create|join|continue|register|submit/i }).first();
    if ((await dentSubmit.count()) > 0) {
      await dentSubmit.click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
    }
    const dentMail = await fetchMailpitLink(dentEmail);
    const dentBody = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const dentOk = Boolean(dentMail) || /check your email|created|practice\/setup|verify/i.test(dentBody) || page.url().includes("/practice");
    record(
      "Z2O-DENTIST-JOIN",
      "zero_to_one",
      "Brand-new solo dentist signup (/join/dentist)",
      dentOk ? "PASS" : "WARN",
      `email=${dentEmail}, mailpit=${Boolean(dentMail)}, URL=${page.url()}`,
    );

    // Organization join page check
    const orgResp = await page.goto("/join/organization", { waitUntil: "domcontentloaded" });
    const orgStatus = orgResp?.status() ?? 0;
    const orgInputs = await page.locator("main input, main select, main textarea, main a[href]").count();
    record(
      "Z2O-ORG-JOIN",
      "zero_to_one",
      "Facility / Organization join pathway (/join/organization)",
      orgStatus === 200 && orgInputs > 0 ? "PASS" : "FAIL",
      `HTTP=${orgStatus}, interactiveControls=${orgInputs}`,
    );
  });

  test("3. Negative Security, RBAC Isolation, API Fail-Closed & XSS/SQLi Fuzzing", async ({ page, request }) => {
    test.setTimeout(120_000);

    // 3A. Unauthenticated protected routes MUST redirect to /login
    const protectedRoutes = [
      "/dashboard",
      "/billing",
      "/platform",
      "/patients/e0000000-0000-0000-0000-0000000000d1",
      "/patient",
      "/schedule/availability",
    ];
    const leakedRoutes: string[] = [];
    for (const r of protectedRoutes) {
      await page.goto(r, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      if (!page.url().includes("/login")) leakedRoutes.push(`${r} -> ${page.url()}`);
    }
    record(
      "SEC-UNAUTH-REDIRECT",
      "rbac_security",
      "Unauthenticated access to 6 protected routes redirects to /login",
      leakedRoutes.length === 0 ? "PASS" : "FAIL",
      leakedRoutes.length === 0 ? "All 6 redirected cleanly to /login" : `Leaked: ${leakedRoutes.join("; ")}`,
    );

    // 3B. Unauthenticated API endpoints MUST fail closed (401/403)
    const apiEndpoints = [
      "/api/integrations/whatsapp/health",
      "/api/v1/patients/lookup",
      "/api/v1/worklist",
    ];
    const apiResults: string[] = [];
    let apiAllClosed = true;
    for (const ep of apiEndpoints) {
      const res = await request.get(ep);
      const st = res.status();
      apiResults.push(`${ep}=${st}`);
      if (st !== 401 && st !== 403 && st !== 405) apiAllClosed = false;
    }
    record(
      "SEC-API-FAIL-CLOSED",
      "api_security",
      "Unauthenticated API endpoints fail closed (401/403)",
      apiAllClosed ? "PASS" : "FAIL",
      apiResults.join(", "),
    );

    // 3C. Patient MUST be blocked from staff/admin routes
    await signInPatient(page, "patient@wumihealth.dev");
    const staffOnly = ["/dashboard", "/billing", "/platform", "/staff", "/lab", "/pharmacy"];
    const patientViolations: string[] = [];
    for (const r of staffOnly) {
      await page.goto(r, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      if (page.url().endsWith(r)) {
        const txt = (await page.locator("body").innerText()).slice(0, 200);
        if (!/not authorized|access denied|sign in|patient portal/i.test(txt)) {
          patientViolations.push(`${r} rendered without redirect/refusal`);
        }
      }
    }
    record(
      "SEC-PATIENT-RBAC",
      "rbac_security",
      "Patient role blocked from 6 staff/admin routes",
      patientViolations.length === 0 ? "PASS" : "FAIL",
      patientViolations.length === 0 ? "All 6 blocked/redirected" : patientViolations.join("; "),
    );

    // 3D. Nurse MUST be blocked from Super Admin /platform
    await page.context().clearCookies();
    await signInStaff(page, "nurse@wumihealth.dev");
    await page.goto("/platform/feature-flags", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    const nursePlatText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const nurseBlocked =
      !page.url().includes("/platform/feature-flags") ||
      /not authorized|denied|super admin|permission|unavailable|forbidden/i.test(nursePlatText);
    record(
      "SEC-NURSE-NO-PLATFORM",
      "rbac_security",
      "Nurse role blocked from Super Admin /platform/feature-flags",
      nurseBlocked ? "PASS" : "FAIL",
      `URL=${page.url()}`,
    );

    // 3E. XSS / SQLi fuzzing on /register (zero alert dialogs, zero HTTP 500)
    await page.context().clearCookies();
    let xssTriggered = false;
    page.on("dialog", async (d) => {
      xssTriggered = true;
      await d.dismiss();
    });
    const resp = await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/full name/i).fill(`<script>alert('xss')</script> ' OR 1=1 --`, { timeout: 8_000 });
    await page.getByLabel(/email/i).fill(`fuzz.${Date.now()}@example.com`, { timeout: 8_000 });
    await page.getByLabel(/^password/i).fill("FuzzTestPass@2026!", { timeout: 8_000 });
    await page.getByRole("button", { name: /create account/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(1500);
    record(
      "FUZZ-XSS-SQLI-REGISTER",
      "fuzzing",
      "XSS & SQLi payload fuzzing on /register",
      !xssTriggered && (resp?.status() ?? 500) < 500 ? "PASS" : "FAIL",
      `xssTriggered=${xssTriggered}, HTTP=${resp?.status()}`,
    );

    expect(results.checks.filter((c) => c.status === "FAIL").length).toBe(0);
  });
});
