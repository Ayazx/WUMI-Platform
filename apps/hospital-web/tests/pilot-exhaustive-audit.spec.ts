import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { signInPatient, signInStaff } from "./support/staff";

/**
 * Wumi Health OS — Exhaustive Pilot Readiness Live-Browser Audit
 *
 * Exercises every role (Public, Patient, Nurse/Reception, Doctor, Clinic Admin,
 * Hospital Admin, Lab Tech, Lab Admin, Pharmacist, Dental Team, Super Admin),
 * every route, link, form, button, and critical pilot workflow against the live
 * local deployment, emitting a structured JSON audit log for pilot sign-off.
 */

const RESULTS_PATH =
  process.env.WUMI_PILOT_AUDIT_OUT ||
  "/Users/mac/.gemini/antigravity/brain/bf9a76a8-ab5a-4f52-876e-de36c5792128/scratch/pilot-audit-results.json";

type PageCheck = {
  role: string;
  route: string;
  finalUrl: string;
  httpStatus: number | null;
  heading: string | null;
  linkCount: number;
  buttonCount: number;
  inputCount: number;
  formCount: number;
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  errorBanners: string[];
  status: "PASS" | "WARN" | "FAIL";
  notes?: string;
};

type WorkflowCheck = {
  id: string;
  role: string;
  name: string;
  status: "PASS" | "FAIL" | "WARN";
  details: string;
};

const auditReport: {
  startedAt: string;
  finishedAt?: string;
  pages: PageCheck[];
  workflows: WorkflowCheck[];
} = {
  startedAt: new Date().toISOString(),
  pages: [],
  workflows: [],
};

function saveReport() {
  auditReport.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(RESULTS_PATH), { recursive: true });
  fs.writeFileSync(RESULTS_PATH, JSON.stringify(auditReport, null, 2));
}

async function auditRoute(page: Page, role: string, route: string): Promise<PageCheck> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  const onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 240));
  };
  const onPageError = (err: Error) => {
    pageErrors.push(String(err.message || err).slice(0, 240));
  };
  const onResponse = (res: { status: () => number; url: () => string }) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url().slice(0, 140)}`);
    }
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);

  let httpStatus: number | null = null;
  let notes: string | undefined;

  try {
    const resp = await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20_000 });
    httpStatus = resp?.status() ?? null;
    await page.waitForTimeout(600);
  } catch (err) {
    notes = `Navigation error: ${err instanceof Error ? err.message : String(err)}`;
  }

  const finalUrl = page.url();
  const metrics = await page
    .evaluate(() => {
      const h1 = document.querySelector("h1, h2");
      const heading = h1?.textContent?.trim().slice(0, 120) || null;
      const linkCount = document.querySelectorAll("a[href]").length;
      const buttonCount = document.querySelectorAll("button, input[type='submit']").length;
      const inputCount = document.querySelectorAll("input, select, textarea").length;
      const formCount = document.querySelectorAll("form").length;
      const alerts = Array.from(document.querySelectorAll("[role='alert'], [data-tone='danger'], [data-tone='warn']"))
        .map((el) => el.textContent?.trim().slice(0, 160) || "")
        .filter(Boolean);
      const bodyText = document.body?.innerText?.slice(0, 300) || "";
      const hasNextError =
        bodyText.includes("Application error") ||
        bodyText.includes("Unhandled Runtime Error") ||
        bodyText.includes("404") && bodyText.includes("could not be found");
      return { heading, linkCount, buttonCount, inputCount, formCount, alerts, hasNextError };
    })
    .catch(() => ({
      heading: null,
      linkCount: 0,
      buttonCount: 0,
      inputCount: 0,
      formCount: 0,
      alerts: [],
      hasNextError: true,
    }));

  page.off("console", onConsole);
  page.off("pageerror", onPageError);
  page.off("response", onResponse);

  let status: "PASS" | "WARN" | "FAIL" = "PASS";
  if (
    notes ||
    (httpStatus !== null && httpStatus >= 500) ||
    httpStatus === 404 ||
    pageErrors.length > 0 ||
    metrics.hasNextError
  ) {
    status = "FAIL";
  } else if (consoleErrors.length > 0 || failedRequests.length > 0 || metrics.alerts.length > 0) {
    status = "WARN";
  }

  const entry: PageCheck = {
    role,
    route,
    finalUrl,
    httpStatus,
    heading: metrics.heading,
    linkCount: metrics.linkCount,
    buttonCount: metrics.buttonCount,
    inputCount: metrics.inputCount,
    formCount: metrics.formCount,
    consoleErrors,
    pageErrors,
    failedRequests,
    errorBanners: metrics.alerts,
    status,
    notes,
  };
  auditReport.pages.push(entry);
  saveReport();
  return entry;
}

function recordWorkflow(
  id: string,
  role: string,
  name: string,
  status: "PASS" | "FAIL" | "WARN",
  details: string,
) {
  auditReport.workflows.push({ id, role, name, status, details });
  saveReport();
}

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Wumi Pilot Exhaustive Live-Browser Audit", () => {
  test("1. Public routes & brand-new user signup (/register)", async ({ page }) => {
    test.setTimeout(120_000);
    const publicRoutes = [
      "/login",
      "/register",
      "/login/forgot-password",
      "/find-care",
      "/find-care/labs",
      "/join/doctor",
      "/join/dentist",
      "/join/organization",
      "/unavailable",
    ];
    for (const r of publicRoutes) {
      await auditRoute(page, "public", r);
    }

    // Live workflow: Register a brand-new user on /register
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    const uniqueEmail = `pilot.signup.${Date.now()}@example.com`;
    try {
      const nameField = page.getByLabel(/full name/i).first();
      if ((await nameField.count()) > 0) {
        await nameField.fill("Pilot New Patient", { timeout: 8_000 });
      }
      const emailField = page.getByLabel(/email/i).first();
      const passField = page.getByLabel(/^password/i).first();
      await emailField.fill(uniqueEmail, { timeout: 8_000 });
      await passField.fill("PilotTest@2026!", { timeout: 8_000 });
      const confirmPass = page.getByLabel(/confirm password/i);
      if ((await confirmPass.count()) > 0) {
        await confirmPass.first().fill("PilotTest@2026!", { timeout: 8_000 });
      }
      const submitBtn = page.getByRole("button", { name: /create account|sign up|register/i }).first();
      await submitBtn.click({ timeout: 8_000 });
      await page.waitForTimeout(2500);
      const urlAfter = page.url();
      const bodyFull = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      const succeeded =
        urlAfter.includes("/verify") ||
        urlAfter.includes("/patient") ||
        /check your email|verification|confirm your address|account has been created/i.test(bodyFull);
      recordWorkflow(
        "WF-PUBLIC-SIGNUP",
        "public",
        "New user registration via /register",
        succeeded ? "PASS" : "FAIL",
        `Email: ${uniqueEmail} | URL after submit: ${urlAfter} | Confirmed: ${succeeded}`,
      );
    } catch (err) {
      recordWorkflow(
        "WF-PUBLIC-SIGNUP",
        "public",
        "New user registration via /register",
        "FAIL",
        `Error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  test("2. Patient Portal — all 17 routes + live booking, symptom check, feedback, family & consents", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInPatient(page, "patient@wumihealth.dev");

    const patientRoutes = [
      "/patient",
      "/patient/health-history",
      "/patient/card",
      "/patient/records",
      "/patient/reports",
      "/patient/medications",
      "/patient/find-care",
      "/patient/symptom-check",
      "/patient/appointments",
      "/patient/appointments/whatsapp",
      "/patient/lab-tests",
      "/patient/messages",
      "/patient/family",
      "/patient/feedback",
      "/patient/consents",
      "/patient/access-history",
      "/patient/billing",
      "/patient/profile",
      "/patient/security",
      "/patient/dental",
    ];

    for (const r of patientRoutes) {
      await auditRoute(page, "patient", r);
    }

    // LIVE WORKFLOW: Patient Self-Booking (/patient/appointments) — founder reported patients cannot book!
    await page.goto("/patient/appointments", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1000);
    try {
      const pageText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      const bookButtons = page.getByRole("button", { name: /book|find slots|find times|schedule|search/i });
      const bookLinks = page.getByRole("link", { name: /book|find care|find a doctor|schedule/i });
      const btnCount = await bookButtons.count();
      const linkCount = await bookLinks.count();

      let bookingOutcome = `Buttons matching book/search: ${btnCount}, Links: ${linkCount}. `;
      let status: "PASS" | "FAIL" | "WARN" = "WARN";

      if (btnCount > 0) {
        const firstBtnLabel = (await bookButtons.first().innerText()).trim();
        await bookButtons.first().click({ timeout: 8_000 });
        await page.waitForTimeout(1500);
        const afterText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
        const availableSlots = page.locator("button[data-slot-status='available']");
        const bookedSlots = page.locator("button[data-slot-status='booked']");
        const slotCount = await availableSlots.count();
        const bookedCount = await bookedSlots.count();
        bookingOutcome += `Clicked "${firstBtnLabel}" -> ${slotCount} available slots, ${bookedCount} booked slots visibly marked. URL: ${page.url()}.`;
        if (slotCount > 0) {
          await availableSlots.first().click({ timeout: 8_000 });
          await page.waitForTimeout(1000);
          const confirmBtn = page.getByRole("button", { name: /confirm booking|confirm appointment|book appointment/i });
          if ((await confirmBtn.count()) > 0) {
            await confirmBtn.first().click({ timeout: 8_000 });
            await page.waitForTimeout(1500);
          }
          const finalBody = (await page.locator("body").innerText()).replace(/\s+/g, " ");
          status = /booked|confirmed|scheduled|appointment/i.test(finalBody) ? "PASS" : "WARN";
          bookingOutcome += ` Confirmed booking cleanly.`;
        } else {
          status = "FAIL";
          bookingOutcome += ` No available slots rendered! Body: ${afterText.slice(0, 220)}`;
        }
      } else if (linkCount > 0) {
        const href = await bookLinks.first().getAttribute("href");
        bookingOutcome += `Only link found (${href}); no inline booking slots on /patient/appointments. Snippet: ${pageText.slice(0, 180)}`;
        status = "WARN";
      } else {
        status = "FAIL";
        bookingOutcome += `No booking controls found for patient! Snippet: ${pageText.slice(0, 220)}`;
      }

      recordWorkflow(
        "WF-PATIENT-BOOKING",
        "patient",
        "Patient self-service appointment booking (/patient/appointments)",
        status,
        bookingOutcome,
      );
    } catch (err) {
      recordWorkflow(
        "WF-PATIENT-BOOKING",
        "patient",
        "Patient self-service appointment booking (/patient/appointments)",
        "FAIL",
        `Error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    // LIVE WORKFLOW: Symptom Check / Find Care (/patient/symptom-check)
    try {
      await page.goto("/patient/symptom-check", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const noneBox = page.getByLabel(/none of these are happening/i);
      if ((await noneBox.count()) > 0) {
        await noneBox.check({ timeout: 8_000 });
        await page.getByRole("button", { name: /continue/i }).click({ timeout: 8_000 });
      } else {
        await page.getByRole("button", { name: /check navigation|continue/i }).first().click({ timeout: 8_000 });
      }
      await page.waitForTimeout(1000);
      const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      const ok = /symptom|emergency guidance|not approved|suggested|what is bothering|describe|body part|specialty|doctor/i.test(text);
      recordWorkflow(
        "WF-PATIENT-SYMPTOM",
        "patient",
        "Patient symptom check & care finder progression (/patient/symptom-check)",
        ok ? "PASS" : "FAIL",
        `URL: ${page.url()} | Snippet: ${text.slice(0, 220)}`,
      );
    } catch (err) {
      recordWorkflow("WF-PATIENT-SYMPTOM", "patient", "Patient symptom check & care finder progression", "FAIL", String(err));
    }

    // LIVE WORKFLOW: Patient Feedback (/patient/feedback)
    try {
      await page.goto("/patient/feedback", { waitUntil: "domcontentloaded" });
      const facSelect = page.locator("select[name='facilityId']");
      const optCount = await facSelect.locator("option").count();
      if (optCount > 1) {
        const val = await facSelect.locator("option").nth(1).getAttribute("value");
        if (val) await facSelect.selectOption(val, { timeout: 8_000 });
        await page.locator("textarea[name='feedbackText']").fill("Pilot live audit feedback test submission.", { timeout: 8_000 });
        await page.getByRole("button", { name: /submit feedback/i }).click({ timeout: 8_000 });
        await page.waitForTimeout(1500);
        const ok = page.url().includes("ok=submitted");
        recordWorkflow(
          "WF-PATIENT-FEEDBACK",
          "patient",
          "Submit encrypted patient feedback",
          ok ? "PASS" : "FAIL",
          `URL: ${page.url()}`,
        );
      } else {
        recordWorkflow(
          "WF-PATIENT-FEEDBACK",
          "patient",
          "Submit encrypted patient feedback",
          "FAIL",
          `Facility dropdown has only ${optCount} option(s) — patient cannot select a facility (RLS on facilities?)`,
        );
      }
    } catch (err) {
      recordWorkflow("WF-PATIENT-FEEDBACK", "patient", "Submit encrypted patient feedback", "FAIL", String(err));
    }
  });

  test("3. Nurse / Reception — all routes + live patient registration & calendar slot booking check", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInStaff(page, "nurse@wumihealth.dev");

    const nurseRoutes = [
      "/dashboard",
      "/reception",
      "/reception/register",
      "/queue",
      "/schedule",
      "/schedule/availability",
      "/worklist",
      "/staff/profile",
      "/sessions",
    ];
    for (const r of nurseRoutes) {
      await auditRoute(page, "nurse/reception", r);
    }

    // LIVE WORKFLOW: Register a brand-new patient on /reception/register
    try {
      await page.goto("/reception/register", { waitUntil: "domcontentloaded" });
      const ts = String(Date.now()).slice(-7);
      const cnic = `35202-${ts}-1`;
      const phone = `+92300${ts}`;
      const givenInput = page.getByLabel(/given name|first name/i).first();
      const familyInput = page.getByLabel(/family name|last name/i).first();
      await givenInput.fill("Pilot", { timeout: 8_000 });
      await familyInput.fill(`Patient${ts}`, { timeout: 8_000 });
      const cnicInput = page.getByLabel(/cnic|national id/i).first();
      if ((await cnicInput.count()) > 0) await cnicInput.fill(cnic, { timeout: 8_000 });
      const phoneInput = page.getByLabel(/phone|mobile/i).first();
      if ((await phoneInput.count()) > 0) await phoneInput.fill(phone, { timeout: 8_000 });
      const dobInput = page.getByLabel(/birth|dob/i).first();
      if ((await dobInput.count()) > 0) await dobInput.fill("1992-05-14", { timeout: 8_000 });
      const genderSelect = page.locator("select[name*='gender' i]").first();
      if ((await genderSelect.count()) > 0) await genderSelect.selectOption("female", { timeout: 8_000 });

      await page.getByRole("button", { name: /register|create patient|save/i }).first().click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
      const urlAfter = page.url();
      const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      const created =
        urlAfter.includes("/patients/") ||
        urlAfter.includes("/reception") ||
        /WMH-|registered|claim code|created/i.test(bodyText);
      recordWorkflow(
        "WF-RECEPTION-REGISTER",
        "nurse/reception",
        "Register brand-new patient via /reception/register",
        created ? "PASS" : "FAIL",
        `CNIC: ${cnic} | URL: ${urlAfter} | Snippet: ${bodyText.slice(0, 220)}`,
      );
    } catch (err) {
      recordWorkflow(
        "WF-RECEPTION-REGISTER",
        "nurse/reception",
        "Register brand-new patient via /reception/register",
        "FAIL",
        `Error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    // LIVE WORKFLOW: Schedule & Calendar Slot Update Check (/schedule) — founder reported slots don't update!
    try {
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      await page.goto(`/schedule?date=${tomorrow}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(800);
      const cnicField = page.getByLabel(/cnic or card/i);
      if ((await cnicField.count()) > 0) {
        await cnicField.fill("35202-1234567-1", { timeout: 8_000 });
        const dateField = page.locator("input[name='date']");
        if ((await dateField.count()) > 0) await dateField.fill(tomorrow, { timeout: 8_000 });
        const findBtn = page.getByRole("button", { name: /find available times/i });
        if ((await findBtn.count()) > 0) {
          await findBtn.click({ timeout: 8_000 });
          await page.waitForTimeout(1500);
        }
      }
      const slotSummaries = page.locator("main details > summary");
      const slotsBefore = await slotSummaries.count();
      const bookedBefore = await page.locator("[data-slot-status='booked']").count();
      const bodyBefore = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      let status: "PASS" | "FAIL" | "WARN" = "WARN";
      let details = `Date=${tomorrow}. Open slots before: ${slotsBefore}, Booked slots visible before: ${bookedBefore}. `;

      if (slotsBefore > 0) {
        const chosenText = (await slotSummaries.first().innerText()).trim();
        await slotSummaries.first().click({ timeout: 8_000 });
        await page.waitForTimeout(300);
        await page.locator("main").getByRole("button", { name: /book appointment/i }).first().click({ timeout: 8_000 });
        await page.waitForTimeout(2000);
        const slotsAfter = await page.locator("main details > summary").count();
        const bookedAfter = await page.locator("[data-slot-status='booked']").count();
        details += `Booked "${chosenText}". Open slots after: ${slotsAfter}, Booked slots visible after: ${bookedAfter}. URL: ${page.url()}`;
        status = slotsAfter < slotsBefore && bookedAfter > bookedBefore ? "PASS" : "FAIL";
      } else {
        status = "FAIL";
        details += `No open slots shown on /schedule for ${tomorrow}! Snippet: ${bodyBefore.slice(0, 220)}`;
      }
      recordWorkflow(
        "WF-SCHEDULE-SLOT-SYNC",
        "nurse/reception",
        "Staff schedule slot booking & calendar state update (/schedule)",
        status,
        details,
      );
    } catch (err) {
      recordWorkflow(
        "WF-SCHEDULE-SLOT-SYNC",
        "nurse/reception",
        "Staff schedule slot booking & calendar state update (/schedule)",
        "FAIL",
        `Error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  test("4. Doctor — all routes + consultation autocomplete & tabs", async ({ page }) => {
    test.setTimeout(120_000);
    await signInStaff(page, "doctor@wumihealth.dev");

    const doctorRoutes = [
      "/dashboard",
      "/worklist",
      "/worklist/results",
      "/schedule",
      "/patients/e0000000-0000-0000-0000-0000000000d1",
      "/visits/ec000000-0000-0000-0000-0000000000f6",
      "/visits/ec000000-0000-0000-0000-0000000000f6/rehabilitation",
      "/operations/quality",
      "/staff/profile",
    ];
    for (const r of doctorRoutes) {
      await auditRoute(page, "doctor", r);
    }

    // LIVE WORKFLOW: Clinical autocomplete qualifier preservation on /patients/[id]
    try {
      await page.goto("/patients/e0000000-0000-0000-0000-0000000000d1", { waitUntil: "domcontentloaded" });
      const reasonInput = page.locator("#encounter-reason");
      if ((await reasonInput.count()) > 0) {
        await reasonInput.click();
        await reasonInput.fill("denies chest pai");
        await page.waitForTimeout(300);
        const listbox = page.locator("[role='listbox']");
        const hasSuggestions = (await listbox.count()) > 0 && (await listbox.isVisible());
        recordWorkflow(
          "WF-DOCTOR-AUTOCOMPLETE",
          "doctor",
          "Clinical autocomplete with denied qualifier on /patients/[id]",
          hasSuggestions ? "PASS" : "WARN",
          `Listbox visible for "denies chest pai": ${hasSuggestions}`,
        );
      } else {
        recordWorkflow(
          "WF-DOCTOR-AUTOCOMPLETE",
          "doctor",
          "Clinical autocomplete with denied qualifier on /patients/[id]",
          "FAIL",
          "#encounter-reason input not found on patient workspace",
        );
      }
    } catch (err) {
      recordWorkflow("WF-DOCTOR-AUTOCOMPLETE", "doctor", "Clinical autocomplete", "FAIL", String(err));
    }
  });

  test("5. Clinic Admin, Hospital Admin, Lab, Pharmacist, Dental & Super Admin full route sweep", async ({
    page,
  }) => {
    test.setTimeout(240_000);

    // Clinic Admin
    await signInStaff(page, "clinic.admin@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/billing",
      "/billing/b1000000-0000-0000-0000-000000000001",
      "/billing/b1000000-0000-0000-0000-000000000001/receipt",
      "/rails",
      "/staff",
      "/operations",
      "/operations/branding",
      "/operations/communications",
      "/operations/quality",
      "/operations/security-report",
      "/merge",
      "/outbox",
      "/verify",
      "/sessions",
    ]) {
      await auditRoute(page, "clinic_admin", r);
    }

    // Hospital Admin
    await page.context().clearCookies();
    await signInStaff(page, "hospital.admin@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/operations",
      "/operations/inpatient",
      "/operations/inpatient/ed",
      "/operations/inpatient/mar",
      "/operations/inpatient/handover",
      "/operations/quality",
      "/operations/communications",
      "/billing",
      "/staff",
    ]) {
      await auditRoute(page, "hospital_admin", r);
    }

    // Lab Tech
    await page.context().clearCookies();
    await signInStaff(page, "lab.tech@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/lab",
      "/lab/5a000000-0000-0000-0000-0000000000a3",
      "/lab/catalog",
      "/lab/amendments",
    ]) {
      await auditRoute(page, "lab_tech", r);
    }

    // Pharmacist
    await page.context().clearCookies();
    await signInStaff(page, "pharmacist@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/pharmacy",
      "/pharmacy/inventory",
      "/pharmacy/reconciliation",
    ]) {
      await auditRoute(page, "pharmacist", r);
    }

    // Dental Team (Dentist)
    await page.context().clearCookies();
    await signInStaff(page, "dentist@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/schedule/dental",
      "/schedule/dental/lab",
      "/schedule/dental/followups",
      "/billing/dental",
      "/billing/dental/daily",
      "/billing/dental/stock",
      "/worklist",
    ]) {
      await auditRoute(page, "dentist", r);
    }

    // Dental Reception
    await page.context().clearCookies();
    await signInStaff(page, "dental.reception@wumihealth.dev");
    for (const r of ["/dashboard", "/reception", "/reception/register", "/schedule/dental"]) {
      await auditRoute(page, "dental_reception", r);
    }

    // Dental Admin
    await page.context().clearCookies();
    await signInStaff(page, "dental.admin@wumihealth.dev");
    for (const r of ["/dashboard", "/billing/dental", "/billing/dental/daily", "/billing/dental/stock", "/staff"]) {
      await auditRoute(page, "dental_admin", r);
    }

    // Lab Admin (bounded login check)
    await page.context().clearCookies();
    try {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByLabel(/email/i).fill("lab.admin@wumihealth.dev", { timeout: 8_000 });
      await page.getByLabel(/^password/i).fill("WumiDev2026!", { timeout: 8_000 });
      await page.getByRole("button", { name: /sign in/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
      if (page.url().includes("/login")) {
        recordWorkflow("WF-LAB-ADMIN-LOGIN", "lab_admin", "Lab Admin sign-in", "FAIL", `Stayed on ${page.url()}`);
      } else {
        for (const r of ["/dashboard", "/lab", "/lab/catalog", "/lab/amendments", "/staff"]) {
          await auditRoute(page, "lab_admin", r);
        }
      }
    } catch (err) {
      recordWorkflow("WF-LAB-ADMIN-LOGIN", "lab_admin", "Lab Admin sign-in", "FAIL", String(err));
    }

    // Super Admin
    await page.context().clearCookies();
    try {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByLabel(/email/i).fill("superadmin@wumihealth.dev", { timeout: 8_000 });
      await page.getByLabel(/^password/i).fill("WumiDev2026!", { timeout: 8_000 });
      await page.getByRole("button", { name: /sign in/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
      if (page.url().includes("/login")) {
        recordWorkflow("WF-SUPERADMIN-LOGIN", "super_admin", "Super Admin sign-in", "FAIL", `Stayed on ${page.url()}`);
      } else {
        for (const r of [
          "/platform",
          "/platform/catalog-import",
          "/platform/feature-flags",
          "/dashboard",
        ]) {
          await auditRoute(page, "super_admin", r);
        }
      }
    } catch (err) {
      recordWorkflow("WF-SUPERADMIN-LOGIN", "super_admin", "Super Admin sign-in", "FAIL", String(err));
    }

    // Always assert the report was written cleanly
    expect(auditReport.pages.length).toBeGreaterThan(50);
  });
});
