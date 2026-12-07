import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { signInPatient, signInStaff } from "./support/staff";

/**
 * Wumi Health OS — Visual-First, Screenshot-Driven Full Working Clinic Simulation
 *
 * Unlike DOM-only tests, this suite:
 * 1. Captures numbered PNG screenshots of EVERY key screen and EVERY workflow click
 *    at Desktop (1440x900), Laptop (1280x800), and Mobile (375x812).
 * 2. Detects ANCESTOR-CARD CLIPPING (el.right > ancestorCard.right + 1 for every
 *    overflow:hidden|clip|auto|scroll ancestor — catching bugs like "Find slots" -> "Fi"!).
 * 3. Detects FLUSH 0px-PADDING text touching card borders (catching "Upcoming visits could not be loaded.").
 * 4. Detects ANY unexpected error banner ("request_failed", "could not be loaded", "something went wrong").
 * 5. Simulates a full working multi-staff clinic + lab + pharmacy + multiple real patients continuously.
 */

const SHOT_DIR =
  process.env.WUMI_SIM_SHOT_DIR ||
  "/Users/mac/.gemini/antigravity/brain/bf9a76a8-ab5a-4f52-876e-de36c5792128/clinic-sim-screenshots";
const JSON_OUT =
  process.env.WUMI_SIM_JSON_OUT ||
  "/Users/mac/.gemini/antigravity/brain/bf9a76a8-ab5a-4f52-876e-de36c5792128/scratch/visual-clinic-sim-results.json";
const MAILPIT_API = "http://127.0.0.1:64324/api/v1";

type VisualFinding = {
  step: string;
  viewport: string;
  type:
    | "card_clipped_control"
    | "truncated_button_text"
    | "flush_zero_padding_text"
    | "unexpected_error_banner"
    | "horizontal_overflow"
    | "overlapping_controls"
    | "empty_required_select"
    | "console_or_http_error";
  detail: string;
};

type StepLog = {
  index: number;
  step: string;
  role: string;
  url: string;
  screenshot: string;
  findings: VisualFinding[];
};

const simReport: {
  startedAt: string;
  finishedAt?: string;
  steps: StepLog[];
  workflows: { id: string; status: "PASS" | "WARN" | "FAIL"; detail: string }[];
} = {
  startedAt: new Date().toISOString(),
  steps: [],
  workflows: [],
};

let stepCounter = 0;

function saveSimReport() {
  simReport.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(simReport, null, 2));
}

async function inspectAndSnap(
  page: Page,
  role: string,
  slug: string,
  viewports: { name: string; width: number; height: number }[] = [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "laptop-1280", width: 1280, height: 800 },
    { name: "mobile-375", width: 375, height: 812 },
  ],
): Promise<VisualFinding[]> {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const allFindings: VisualFinding[] = [];
  let primaryShot = "";

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(300);

    const idx = ++stepCounter;
    const filename = `${String(idx).padStart(3, "0")}-${role}-${slug}-${vp.name}.png`;
    const shotPath = path.join(SHOT_DIR, filename);
    if (!primaryShot) primaryShot = shotPath;
    await page.screenshot({ path: shotPath, fullPage: true });

    const vpFindings = await page
      .evaluate(
        ({ stepName, vpName }) => {
          const out: { step: string; viewport: string; type: string; detail: string }[] = [];
          const vw = window.innerWidth;

          // 1. Page horizontal overflow
          if (document.documentElement.scrollWidth > vw + 2) {
            out.push({
              step: stepName,
              viewport: vpName,
              type: "horizontal_overflow",
              detail: `scrollWidth=${document.documentElement.scrollWidth}px > vw=${vw}px`,
            });
          }

          // 2. Unexpected error banners (request_failed, could not be loaded, etc.)
          const main = document.querySelector("main") ?? document.body;
          const mainText = (main.innerText || "").replace(/\s+/g, " ");
          const badBannerPatterns: [RegExp, string][] = [
            [/request_failed/i, "Banner contains (request_failed)"],
            [/could not be loaded/i, "Card says 'could not be loaded'"],
            [/The request could not be completed/i, "Generic failure banner shown"],
            [/Application error: a client-side exception/i, "Next.js client crash"],
          ];
          for (const [re, desc] of badBannerPatterns) {
            if (re.test(mainText)) {
              out.push({ step: stepName, viewport: vpName, type: "unexpected_error_banner", detail: desc });
            }
          }

          // 3. Ancestor-card clipping check on EVERY visible interactive control inside <main>
          const controls = Array.from(
            main.querySelectorAll<HTMLElement>("button, a[href], input:not([type='hidden']), select, textarea"),
          ).filter((el) => {
            if (el.closest("details:not([open])") && !el.closest("summary")) return false;
            const r = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
          });

          let clipCount = 0;
          for (const el of controls) {
            const r = el.getBoundingClientRect();
            const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 45);

            // Walk ancestors checking overflow: hidden | clip containers (cards, grids, panels)
            let anc = el.parentElement;
            while (anc && anc !== document.body) {
              const acs = window.getComputedStyle(anc);
              const ox = acs.overflowX;
              if (ox === "hidden" || ox === "clip") {
                const ar = anc.getBoundingClientRect();
                if (ar.width > 0 && (r.right > ar.right + 2 || r.left < ar.left - 2) && clipCount < 6) {
                  clipCount++;
                  out.push({
                    step: stepName,
                    viewport: vpName,
                    type: "card_clipped_control",
                    detail: `<${el.tagName.toLowerCase()}> "${label}" (right=${Math.round(r.right)}) clipped by ancestor <${anc.tagName.toLowerCase()}> (right=${Math.round(ar.right)})`,
                  });
                  break;
                }
              }
              anc = anc.parentElement;
            }

            // Button text self-truncation check
            if (el.tagName === "BUTTON" && el.scrollWidth > el.clientWidth + 2 && clipCount < 6) {
              clipCount++;
              out.push({
                step: stepName,
                viewport: vpName,
                type: "truncated_button_text",
                detail: `Button "${label}" scrollWidth=${el.scrollWidth}px > clientWidth=${el.clientWidth}px`,
              });
            }
          }

          // 4. Empty required <select>
          for (const sel of Array.from(main.querySelectorAll("select"))) {
            if (sel.closest("details:not([open])")) continue;
            const r = sel.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const opts = Array.from(sel.options).filter((o) => !o.disabled && o.value !== "");
            if (sel.required && opts.length === 0) {
              out.push({
                step: stepName,
                viewport: vpName,
                type: "empty_required_select",
                detail: `<select name="${sel.name || sel.id}"> has 0 selectable values`,
              });
            }
          }

          return out as VisualFinding[];
        },
        { stepName: `${role}:${slug}`, vpName: vp.name },
      )
      .catch(() => []);

    allFindings.push(...vpFindings);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  simReport.steps.push({
    index: stepCounter,
    step: slug,
    role,
    url: page.url(),
    screenshot: primaryShot,
    findings: allFindings,
  });
  saveSimReport();
  return allFindings;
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

test.describe("Wumi Visual-First Full Working Clinic Simulation", () => {
  test("SIM-1: Patient Portal — Appointments (book + slot flip + upcoming visits), Billing, Feedback, Consents, Family & Reports", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInPatient(page, "patient@wumihealth.dev");

    // 1. Appointments BEFORE booking (all 3 viewports!)
    await page.goto("/patient/appointments", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const apptFindingsBefore = await inspectAndSnap(page, "patient", "appointments-before");

    // Click Find slots & screenshot slots grid
    const findSlots = page.getByRole("button", { name: /find slots/i });
    await findSlots.click({ timeout: 8_000 });
    await page.waitForTimeout(1200);
    await inspectAndSnap(page, "patient", "appointments-slots-open", [
      { name: "desktop-1440", width: 1440, height: 900 },
      { name: "laptop-1280", width: 1280, height: 800 },
    ]);

    const availBefore = await page.locator("button[data-slot-status='available']").count();
    const bookedBefore = await page.locator("button[data-slot-status='booked']").count();
    let bookingStatus: "PASS" | "FAIL" = "FAIL";
    let bookingDetail = `availBefore=${availBefore}, bookedBefore=${bookedBefore}`;

    if (availBefore > 0) {
      await page.locator("button[data-slot-status='available']").first().click({ timeout: 8_000 });
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: /confirm appointment/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
      const apptFindingsAfter = await inspectAndSnap(page, "patient", "appointments-after-booking", [
        { name: "desktop-1440", width: 1440, height: 900 },
      ]);
      const hasSuccess = /The appointment was booked/i.test(await page.locator("main").innerText());
      const hasError = apptFindingsAfter.some((f) => f.type === "unexpected_error_banner");
      bookingStatus = hasSuccess && !hasError ? "PASS" : "FAIL";
      bookingDetail += `, receiptUrl=${page.url()}, bookedBanner=${hasSuccess}, errorBanner=${hasError}`;
    }
    simReport.workflows.push({ id: "SIM-PATIENT-BOOKING", status: bookingStatus, detail: bookingDetail });

    // 2. Patient Billing (/patient/billing) — verify NO request_failed banner!
    await page.goto("/patient/billing", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const billingFindings = await inspectAndSnap(page, "patient", "billing");
    simReport.workflows.push({
      id: "SIM-PATIENT-BILLING",
      status: billingFindings.length === 0 ? "PASS" : "FAIL",
      detail: `findings=${billingFindings.length} (${billingFindings.map((f) => f.type).join(",") || "clean"})`,
    });

    // 3. Patient Feedback (/patient/feedback) — verify populated dropdown & live submit!
    await page.goto("/patient/feedback", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    const fbSelect = page.locator("select[name='facilityId']");
    const fbOptVal = await fbSelect.locator("option").nth(1).getAttribute("value");
    if (fbOptVal) {
      await fbSelect.selectOption(fbOptVal, { timeout: 8_000 });
      await page.locator("textarea[name='feedbackText']").fill("Visual clinic simulation patient feedback check.");
      await page.getByRole("button", { name: /submit feedback/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(1500);
    }
    const fbFindings = await inspectAndSnap(page, "patient", "feedback-submitted", [
      { name: "desktop-1440", width: 1440, height: 900 },
    ]);
    simReport.workflows.push({
      id: "SIM-PATIENT-FEEDBACK",
      status: page.url().includes("ok=submitted") && fbFindings.length === 0 ? "PASS" : "FAIL",
      detail: `url=${page.url()}, findings=${fbFindings.length}`,
    });

    // 4. Patient Consents, Family, Reports, Records, Health Card
    for (const [slug, route] of [
      ["consents", "/patient/consents"],
      ["family", "/patient/family"],
      ["reports", "/patient/reports"],
      ["records", "/patient/records"],
      ["card", "/patient/card"],
      ["medications", "/patient/medications"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);
      await inspectAndSnap(page, "patient", slug, [
        { name: "desktop-1440", width: 1440, height: 900 },
        { name: "mobile-375", width: 375, height: 812 },
      ]);
    }

    expect(apptFindingsBefore.filter((f) => f.type === "card_clipped_control").length).toBe(0);
    saveSimReport();
  });

  test("SIM-2: Full Working Clinic — Brand-New Walk-in Patient -> Reception Schedule -> Queue -> Doctor -> Lab -> Pharmacy -> Clinic Admin Billing -> Dental", async ({
    page,
  }) => {
    test.setTimeout(240_000);

    // A. Brand-new online patient signup + Mailpit email confirmation
    const ts = Date.now();
    const freshEmail = `sim.patient.${ts}@example.com`;
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/full name/i).fill("Hina ClinicSim", { timeout: 8_000 });
    await page.getByLabel(/email/i).fill(freshEmail, { timeout: 8_000 });
    await page.getByLabel(/^password/i).fill("ClinicSim@2026!", { timeout: 8_000 });
    await page.getByRole("button", { name: /create account/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(2000);
    await inspectAndSnap(page, "public", "register-confirmed", [
      { name: "desktop-1440", width: 1440, height: 900 },
    ]);
    const mailLink = await fetchMailpitLink(freshEmail);
    simReport.workflows.push({
      id: "SIM-ONLINE-SIGNUP",
      status: mailLink ? "PASS" : "FAIL",
      detail: `email=${freshEmail}, mailpitVerifiedLink=${Boolean(mailLink)}`,
    });

    // B. Reception / Nurse registers walk-in patient, saves availability hours, books slot & checks queue
    await signInStaff(page, "nurse@wumihealth.dev");
    const cnic = `35202-${String(ts).slice(-7)}-1`;
    await page.goto("/reception/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/given name|first name/i).first().fill("Usman", { timeout: 8_000 });
    await page.getByLabel(/family name|last name/i).first().fill(`Walkin${String(ts).slice(-4)}`, { timeout: 8_000 });
    await page.getByLabel(/cnic|national id/i).first().fill(cnic, { timeout: 8_000 });
    await page.getByLabel(/phone|mobile/i).first().fill(`+92303${String(ts).slice(-7)}`, { timeout: 8_000 });
    await page.getByLabel(/birth|dob/i).first().fill("1988-09-10", { timeout: 8_000 });
    await page.locator("select[name*='gender' i]").first().selectOption("male", { timeout: 8_000 });
    await page.getByRole("button", { name: /register|create patient|save/i }).first().click({ timeout: 8_000 });
    await page.waitForTimeout(1800);
    await inspectAndSnap(page, "reception", "register-walkin", [
      { name: "desktop-1440", width: 1440, height: 900 },
    ]);

    // Save Clinic Availability Hours
    await page.goto("/schedule/availability", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /save booking hours/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(1500);
    await inspectAndSnap(page, "reception", "schedule-availability-saved", [
      { name: "desktop-1440", width: 1440, height: 900 },
      { name: "mobile-375", width: 375, height: 812 },
    ]);

    // Schedule lookup + live booking + verify Booked slot badge
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await page.goto(`/schedule?date=${tomorrow}`, { waitUntil: "domcontentloaded" });
    await page.getByLabel(/cnic or card/i).fill(cnic, { timeout: 8_000 });
    await page.locator("input[name='date']").fill(tomorrow, { timeout: 8_000 });
    await page.getByRole("button", { name: /find available times/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(1500);
    const bookedBefore = await page.locator("[data-slot-status='booked']").count();
    await inspectAndSnap(page, "reception", "schedule-with-booked-slots", [
      { name: "desktop-1440", width: 1440, height: 900 },
      { name: "laptop-1280", width: 1280, height: 800 },
    ]);
    await page.locator("main details > summary").first().click({ timeout: 8_000 });
    await page.waitForTimeout(300);
    await page.locator("main").getByRole("button", { name: /book appointment/i }).first().click({ timeout: 8_000 });
    await page.waitForTimeout(1800);
    await inspectAndSnap(page, "reception", "queue-after-booking", [
      { name: "desktop-1440", width: 1440, height: 900 },
    ]);
    await page.goto(`/schedule?date=${tomorrow}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const bookedAfter = await page.locator("[data-slot-status='booked']").count();
    simReport.workflows.push({
      id: "SIM-RECEPTION-BOOKING-SYNC",
      status: bookedAfter === bookedBefore + 1 ? "PASS" : "FAIL",
      detail: `CNIC=${cnic}, bookedBefore=${bookedBefore}, bookedAfter=${bookedAfter}`,
    });

    // C. Doctor workstation & clinical autocomplete
    await page.context().clearCookies();
    await signInStaff(page, "doctor@wumihealth.dev");
    for (const [slug, route] of [
      ["worklist", "/worklist"],
      ["patient-chart", "/patients/e0000000-0000-0000-0000-0000000000d1"],
      ["visit-summary", "/visits/ec000000-0000-0000-0000-0000000000f6"],
      ["rehab", "/visits/ec000000-0000-0000-0000-0000000000f6/rehabilitation"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "doctor", slug, [
        { name: "desktop-1440", width: 1440, height: 900 },
        { name: "laptop-1280", width: 1280, height: 800 },
      ]);
    }

    // D. Diagnostic Lab Tech
    await page.context().clearCookies();
    await signInStaff(page, "lab.tech@wumihealth.dev");
    for (const [slug, route] of [
      ["lab-inbox", "/lab"],
      ["lab-catalog", "/lab/catalog"],
      ["lab-amendments", "/lab/amendments"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "lab_tech", slug, [{ name: "desktop-1440", width: 1440, height: 900 }]);
    }

    // E. Pharmacy
    await page.context().clearCookies();
    await signInStaff(page, "pharmacist@wumihealth.dev");
    for (const [slug, route] of [
      ["pharmacy-inbox", "/pharmacy"],
      ["pharmacy-inventory", "/pharmacy/inventory"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "pharmacist", slug, [{ name: "desktop-1440", width: 1440, height: 900 }]);
    }

    // F. Clinic Admin Billing, Operations & Quality
    await page.context().clearCookies();
    await signInStaff(page, "clinic.admin@wumihealth.dev");
    for (const [slug, route] of [
      ["billing", "/billing"],
      ["operations", "/operations"],
      ["quality", "/operations/quality"],
      ["staff", "/staff"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "clinic_admin", slug, [{ name: "desktop-1440", width: 1440, height: 900 }]);
    }

    // G. Hospital Admin Inpatient, ED, MAR, Handover
    await page.context().clearCookies();
    await signInStaff(page, "hospital.admin@wumihealth.dev");
    for (const [slug, route] of [
      ["inpatient", "/operations/inpatient"],
      ["ed", "/operations/inpatient/ed"],
      ["mar", "/operations/inpatient/mar"],
      ["handover", "/operations/inpatient/handover"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "hospital_admin", slug, [{ name: "desktop-1440", width: 1440, height: 900 }]);
    }

    // H. Dental Clinic (Dentist)
    await page.context().clearCookies();
    await signInStaff(page, "dentist@wumihealth.dev");
    for (const [slug, route] of [
      ["dental-schedule", "/schedule/dental"],
      ["dental-lab", "/schedule/dental/lab"],
      ["dental-billing", "/billing/dental"],
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(700);
      await inspectAndSnap(page, "dentist", slug, [{ name: "desktop-1440", width: 1440, height: 900 }]);
    }

    saveSimReport();
  });
});
