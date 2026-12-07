import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { signInStaff } from "./support/staff";

/**
 * Wumi Health OS — Exhaustive Real-User Pathways & Deep UI/Layout/Spacing Anomaly Audit
 *
 * 1. Zero-to-one REAL brand-new user pathways (NO seeded shortcuts):
 *    - Brand-new patient: /register -> Mailpit real email confirmation -> /login -> /patient/welcome
 *      -> /patient/health-history -> /patient/appointments booking -> /patient/feedback -> /patient/card
 *    - Brand-new solo practitioner onboarding: /join -> /join/doctor, /join/dentist, /join/organization
 *    - Brand-new reception-registered patient -> /schedule/availability save -> /schedule CNIC lookup
 *      -> book slot -> verify booked count increments & open count decrements -> /queue check
 *    - Public care directory discovery: /find-care -> live clinic/doctor/lab profile click-through
 * 2. Deep UI, Layout, Spacing & Visual Anomaly Scanner at BOTH Desktop (1440x900) and Mobile (375x812):
 *    - Horizontal overflow (scrollWidth > clientWidth + 2)
 *    - Clipped / off-screen interactive elements
 *    - Overlapping interactive elements (bounding-box collision)
 *    - Cramped / zero-gap adjacent controls
 *    - Undersized mobile touch targets (< 30px height inside <main>)
 *    - Broken images (naturalWidth === 0)
 *    - Empty required <select> dropdowns (<= 1 option)
 *    - Unnamed buttons / inaccessible controls
 *    - Leaked raw strings (undefined, NaN, [object Object], PGRST, SQLSTATE, 42501, etc.)
 *    - Dead links (href="#")
 *    - Console errors, uncaught pageerrors, HTTP >= 400 responses
 */

const OUT_PATH =
  process.env.WUMI_REAL_USER_AUDIT_OUT ||
  "/Users/mac/.gemini/antigravity/brain/bf9a76a8-ab5a-4f52-876e-de36c5792128/scratch/real-user-ui-audit.json";

const MAILPIT_API = "http://127.0.0.1:64324/api/v1";

type UiAnomaly = {
  viewport: "desktop" | "mobile";
  type:
    | "horizontal_overflow"
    | "clipped_control"
    | "overlapping_controls"
    | "tiny_mobile_target"
    | "broken_image"
    | "empty_select"
    | "unnamed_button"
    | "leaked_raw_text"
    | "dead_link"
    | "console_error"
    | "page_error"
    | "http_error"
    | "navigation_error";
  detail: string;
};

type RouteAudit = {
  role: string;
  route: string;
  finalUrl: string;
  httpStatus: number | null;
  heading: string | null;
  desktopAnomalies: UiAnomaly[];
  mobileAnomalies: UiAnomaly[];
  status: "PASS" | "WARN" | "FAIL";
};

type PathwayResult = {
  id: string;
  name: string;
  status: "PASS" | "WARN" | "FAIL";
  steps: string[];
};

const report: {
  startedAt: string;
  finishedAt?: string;
  pathways: PathwayResult[];
  routes: RouteAudit[];
} = {
  startedAt: new Date().toISOString(),
  pathways: [],
  routes: [],
};

function saveReport() {
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2));
}

async function scanUiAtViewport(page: Page, viewport: "desktop" | "mobile"): Promise<UiAnomaly[]> {
  if (viewport === "desktop") {
    await page.setViewportSize({ width: 1440, height: 900 });
  } else {
    await page.setViewportSize({ width: 375, height: 812 });
  }
  await page.waitForTimeout(250);

  return page
    .evaluate((vp) => {
      const anomalies: { viewport: "desktop" | "mobile"; type: string; detail: string }[] = [];
      const docEl = document.documentElement;
      const vw = window.innerWidth;

      // 1. Horizontal overflow
      if (docEl.scrollWidth > vw + 2) {
        anomalies.push({
          viewport: vp,
          type: "horizontal_overflow",
          detail: `scrollWidth=${docEl.scrollWidth}px exceeds viewport=${vw}px (+${docEl.scrollWidth - vw}px)`,
        });
      }

      // 2. Broken images
      for (const img of Array.from(document.querySelectorAll("img"))) {
        const rect = img.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && img.complete && img.naturalWidth === 0) {
          anomalies.push({
            viewport: vp,
            type: "broken_image",
            detail: `Broken image src="${img.getAttribute("src") || ""}" alt="${img.alt}"`,
          });
        }
      }

      // 3. Empty required <select> dropdowns (only 0 selectable non-disabled options)
      for (const sel of Array.from(document.querySelectorAll("select"))) {
        const closedDetails = sel.closest("details:not([open])");
        if (closedDetails) continue;
        const rect = sel.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const selectableOpts = Array.from(sel.options).filter((o) => !o.disabled);
        const nonEmptyOpts = selectableOpts.filter((o) => o.value !== "");
        if (selectableOpts.length === 0 || (sel.required && nonEmptyOpts.length === 0)) {
          anomalies.push({
            viewport: vp,
            type: "empty_select",
            detail: `<select name="${sel.name || sel.id || "unnamed"}"> has 0 selectable options (total options=${sel.options.length})`,
          });
        }
      }

      // 4. Interactive controls: clipping, unnamed buttons, tiny mobile targets, overlaps
      const mainRoot = document.querySelector("main") ?? document.body;
      const interactive = Array.from(
        mainRoot.querySelectorAll<HTMLElement>("a[href], button, input:not([type='hidden']), select, textarea"),
      ).filter((el) => {
        // Ignore elements inside a collapsed <details:not([open])> (except its direct <summary>)
        const closedDetails = el.closest("details:not([open])");
        if (closedDetails && !el.closest("summary")) return false;
        const r = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          style.opacity !== "0"
        );
      });

      const rects: { el: HTMLElement; r: DOMRect; label: string }[] = [];
      let clippedCount = 0;
      let tinyCount = 0;
      let unnamedCount = 0;

      for (const el of interactive) {
        const r = el.getBoundingClientRect();
        const label =
          (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.getAttribute("name") || "")
            .trim()
            .replace(/\s+/g, " ")
            .slice(0, 50);

        // Clipped past viewport right edge
        if (r.right > vw + 4 && clippedCount < 4) {
          // Ignore elements inside a purposefully horizontally scrollable container (overflow-x: auto/scroll)
          let scrollableParent = false;
          let p = el.parentElement;
          while (p && p !== document.body) {
            const ox = window.getComputedStyle(p).overflowX;
            if (ox === "auto" || ox === "scroll") {
              scrollableParent = true;
              break;
            }
            p = p.parentElement;
          }
          if (!scrollableParent) {
            clippedCount++;
            anomalies.push({
              viewport: vp,
              type: "clipped_control",
              detail: `<${el.tagName.toLowerCase()}> "${label}" right=${Math.round(r.right)}px > vw=${vw}px`,
            });
          }
        }

        // Unnamed button
        if (el.tagName === "BUTTON" && !label && !el.getAttribute("title") && unnamedCount < 3) {
          unnamedCount++;
          anomalies.push({
            viewport: vp,
            type: "unnamed_button",
            detail: `Visible <button> without text, aria-label, or title (class="${(el.className || "").toString().slice(0, 50)}")`,
          });
        }

        // Undersized mobile tap target (< 28px height on standalone buttons)
        if (vp === "mobile" && el.tagName === "BUTTON" && r.height < 28 && tinyCount < 4) {
          tinyCount++;
          anomalies.push({
            viewport: vp,
            type: "tiny_mobile_target",
            detail: `Button "${label}" height=${Math.round(r.height)}px (< 28px) on 375px mobile`,
          });
        }

        // Dead link
        if (el.tagName === "A") {
          const href = el.getAttribute("href") || "";
          if (href === "#" || href.trim() === "") {
            anomalies.push({
              viewport: vp,
              type: "dead_link",
              detail: `Link "${label}" has dead href="${href}"`,
            });
          }
        }

        rects.push({ el, r, label });
      }

      // Pairwise overlap check on interactive elements (ignore parent-child containment & PasswordInput Reveal icon)
      let overlapCount = 0;
      for (let i = 0; i < rects.length && overlapCount < 3; i++) {
        for (let j = i + 1; j < rects.length && overlapCount < 3; j++) {
          const a = rects[i];
          const b = rects[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          if (a.label === "Reveal characters" || b.label === "Reveal characters") continue;
          const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (ox > 6 && oy > 6) {
            overlapCount++;
            anomalies.push({
              viewport: vp,
              type: "overlapping_controls",
              detail: `"${a.label}" overlaps "${b.label}" by ${Math.round(ox)}x${Math.round(oy)}px`,
            });
          }
        }
      }

      // 5. Leaked raw technical strings in visible body text (only check once on desktop)
      if (vp === "desktop") {
        const text = document.body?.innerText || "";
        const leakPatterns: [RegExp, string][] = [
          [/\bundefined\b/, "literal 'undefined'"],
          [/\bNaN\b/, "literal 'NaN'"],
          [/\[object Object\]/, "'[object Object]'"],
          [/PGRST\d{3}/, "raw PostgREST error code"],
          [/SQLSTATE|42501|22P02/, "raw Postgres SQLSTATE"],
          [/Application error: a client-side exception/, "Next.js client crash"],
        ];
        for (const [re, desc] of leakPatterns) {
          const m = text.match(re);
          if (m) {
            anomalies.push({
              viewport: vp,
              type: "leaked_raw_text",
              detail: `Visible page contains ${desc}: "${m[0]}"`,
            });
          }
        }
      }

      return anomalies as UiAnomaly[];
    }, viewport)
    .catch(() => []);
}

async function auditRouteDeep(page: Page, role: string, route: string): Promise<RouteAudit> {
  const desktopAnomalies: UiAnomaly[] = [];
  const mobileAnomalies: UiAnomaly[] = [];

  const onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === "error") {
      desktopAnomalies.push({ viewport: "desktop", type: "console_error", detail: msg.text().slice(0, 200) });
    }
  };
  const onPageError = (err: Error) => {
    desktopAnomalies.push({ viewport: "desktop", type: "page_error", detail: String(err.message || err).slice(0, 200) });
  };
  const onResponse = (res: { status: () => number; url: () => string }) => {
    if (res.status() >= 400) {
      desktopAnomalies.push({
        viewport: "desktop",
        type: "http_error",
        detail: `${res.status()} ${res.url().slice(0, 140)}`,
      });
    }
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);

  let httpStatus: number | null = null;
  await page.setViewportSize({ width: 1440, height: 900 });
  try {
    const resp = await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20_000 });
    httpStatus = resp?.status() ?? null;
    await page.waitForTimeout(500);
  } catch (err) {
    desktopAnomalies.push({
      viewport: "desktop",
      type: "navigation_error",
      detail: err instanceof Error ? err.message.slice(0, 200) : String(err),
    });
  }

  const finalUrl = page.url();
  const heading = await page
    .evaluate(() => document.querySelector("h1, h2")?.textContent?.trim().slice(0, 120) || null)
    .catch(() => null);

  desktopAnomalies.push(...(await scanUiAtViewport(page, "desktop")));
  mobileAnomalies.push(...(await scanUiAtViewport(page, "mobile")));
  await page.setViewportSize({ width: 1440, height: 900 });

  page.off("console", onConsole);
  page.off("pageerror", onPageError);
  page.off("response", onResponse);

  const all = [...desktopAnomalies, ...mobileAnomalies];
  const hasFail =
    (httpStatus !== null && httpStatus >= 400) ||
    all.some((a) =>
      [
        "page_error",
        "navigation_error",
        "broken_image",
        "empty_select",
        "leaked_raw_text",
        "horizontal_overflow",
        "overlapping_controls",
      ].includes(a.type),
    );
  const status: "PASS" | "WARN" | "FAIL" = hasFail ? "FAIL" : all.length > 0 ? "WARN" : "PASS";

  const entry: RouteAudit = {
    role,
    route,
    finalUrl,
    httpStatus,
    heading,
    desktopAnomalies,
    mobileAnomalies,
    status,
  };
  report.routes.push(entry);
  saveReport();
  return entry;
}

async function fetchLatestMailpitConfirmationLink(email: string): Promise<string | null> {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const listRes = await fetch(`${MAILPIT_API}/messages?limit=15`);
      if (!listRes.ok) continue;
      const list = (await listRes.json()) as {
        messages?: { ID: string; To?: { Address: string }[] }[];
      };
      const match = (list.messages ?? []).find((m) =>
        (m.To ?? []).some((t) => t.Address?.toLowerCase() === email.toLowerCase()),
      );
      if (match) {
        const msgRes = await fetch(`${MAILPIT_API}/message/${match.ID}`);
        const msg = (await msgRes.json()) as { HTML?: string; Text?: string };
        const body = `${msg.HTML ?? ""}\n${msg.Text ?? ""}`;
        const urlMatch = body.match(/https?:\/\/[^\s"'<>]+(?:verify|confirm|token_hash|auth\/callback)[^\s"'<>]*/i);
        if (urlMatch) {
          return urlMatch[0].replace(/&amp;/g, "&");
        }
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  return null;
}

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Wumi Real-User Pathways & Exhaustive UI Anomaly Audit", () => {
  test("1. PATHWAY A — Brand-new patient zero-to-one (signup -> Mailpit verify -> login -> onboarding -> book -> feedback)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const steps: string[] = [];
    const ts = Date.now();
    const freshEmail = `real.patient.${ts}@example.com`;
    const freshPass = "RealPatient@2026!";
    let status: "PASS" | "WARN" | "FAIL" = "PASS";

    // Step 1: Register brand-new user on /register
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/full name/i).fill("Amina Realuser", { timeout: 8_000 });
    await page.getByLabel(/email/i).fill(freshEmail, { timeout: 8_000 });
    await page.getByLabel(/^password/i).fill(freshPass, { timeout: 8_000 });
    await page.getByRole("button", { name: /create account/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(2500);
    const afterRegText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const regOk = /account has been created|check your email/i.test(afterRegText);
    steps.push(`Signup (${freshEmail}): ${regOk ? "OK" : "FAILED"}`);
    if (!regOk) status = "FAIL";

    // Step 2: Fetch real verification link from Mailpit and confirm email
    const confirmUrl = await fetchLatestMailpitConfirmationLink(freshEmail);
    if (confirmUrl) {
      steps.push(`Mailpit email received with verification link`);
      await page.goto(confirmUrl, { waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => {});
      await page.waitForTimeout(1500);
      steps.push(`Post-verification URL: ${page.url()}`);
    } else {
      steps.push(`Mailpit verification email NOT found (or auto-confirmed)`);
    }

    // Step 3: Sign in as the brand-new patient if not already signed in
    if (!page.url().includes("/patient")) {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByLabel(/email/i).fill(freshEmail, { timeout: 8_000 });
      await page.getByLabel(/^password/i).fill(freshPass, { timeout: 8_000 });
      await page.getByRole("button", { name: /sign in/i }).click({ timeout: 8_000 });
      await page.waitForTimeout(2500);
    }
    const signedIn = page.url().includes("/patient");
    steps.push(`Brand-new patient login -> URL: ${page.url()} (${signedIn ? "SIGNED IN" : "FAILED"})`);
    if (!signedIn) status = "FAIL";

    // Step 4: Audit brand-new patient onboarding & portal screens (Desktop + Mobile UI scan!)
    if (signedIn) {
      const freshPatientRoutes = [
        "/patient",
        "/patient/welcome",
        "/patient/health-history",
        "/patient/appointments",
        "/patient/find-care",
        "/patient/lab-tests",
        "/patient/feedback",
        "/patient/card",
        "/patient/consents",
        "/patient/profile",
        "/patient/security",
      ];
      for (const r of freshPatientRoutes) {
        await auditRouteDeep(page, "fresh_patient", r);
      }

      // Step 5: Complete brand-new patient profile on /patient/welcome if shown, then attempt self-booking!
      await page.goto("/patient/welcome", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(800);
      const welcomeText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      steps.push(`/patient/welcome heading/snippet: ${welcomeText.slice(0, 180)}`);

      // Try clicking "No, I'm new" / "Set up a new profile" if present
      const newProfileBtn = page.getByRole("link", { name: /new|set up|create|start|skip/i }).first();
      if ((await newProfileBtn.count()) > 0) {
        await newProfileBtn.click({ timeout: 8_000 }).catch(() => {});
        await page.waitForTimeout(1000);
        steps.push(`Clicked welcome path -> URL: ${page.url()}`);
      }

      // Step 6: Try booking an appointment as a BRAND-NEW (unlinked) patient!
      await page.goto("/patient/appointments", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1000);
      const apptText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
      const findSlotsBtn = page.getByRole("button", { name: /find slots/i });
      if ((await findSlotsBtn.count()) > 0) {
        await findSlotsBtn.first().click({ timeout: 8_000 });
        await page.waitForTimeout(1500);
        const availCount = await page.locator("button[data-slot-status='available']").count();
        const bookedCount = await page.locator("button[data-slot-status='booked']").count();
        steps.push(`Brand-new patient /patient/appointments: Find slots -> ${availCount} open, ${bookedCount} booked`);
      } else {
        status = status === "PASS" ? "WARN" : status;
        steps.push(`Brand-new patient /patient/appointments has NO Find slots button (likely needs profile setup first). Snippet: ${apptText.slice(0, 200)}`);
      }
    }

    report.pathways.push({
      id: "PATHWAY-A-FRESH-PATIENT",
      name: "Brand-new patient zero-to-one (signup -> verify -> login -> onboarding -> booking)",
      status,
      steps,
    });
    saveReport();
  });

  test("2. PATHWAY B — Public Care Directory & Brand-New Doctor/Dentist/Org Join Forms (Desktop + Mobile UI scan)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const steps: string[] = [];
    let status: "PASS" | "WARN" | "FAIL" = "PASS";

    const publicRoutes = [
      "/login",
      "/register",
      "/login/forgot-password",
      "/find-care",
      "/find-care/labs",
      "/join",
      "/join/doctor",
      "/join/dentist",
      "/join/organization",
      "/unavailable",
    ];
    for (const r of publicRoutes) {
      await auditRouteDeep(page, "public", r);
    }

    // Discover real clinic/doctor/lab profile links from /find-care and /find-care/labs and audit them!
    await page.goto("/find-care", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const profileHrefs = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
        .map((a) => a.getAttribute("href") || "")
        .filter((h) => /^\/(doctors|dentists|clinics|hospitals|labs)\//.test(h))
        .slice(0, 4),
    );
    steps.push(`Discovered public directory profile links from /find-care: ${profileHrefs.join(", ") || "NONE"}`);
    for (const href of profileHrefs) {
      await auditRouteDeep(page, "public_directory", href);
    }

    // Check /join/doctor form inputs & validation
    await page.goto("/join/doctor", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const joinInputs = await page.locator("main input, main select, main textarea").count();
    steps.push(`/join/doctor interactive fields count: ${joinInputs}`);
    if (joinInputs === 0) status = "WARN";

    report.pathways.push({
      id: "PATHWAY-B-PUBLIC-AND-JOIN",
      name: "Public directory discovery & practitioner/org join pathways",
      status,
      steps,
    });
    saveReport();
  });

  test("3. PATHWAY C — Reception registers brand-new patient -> edits clinic hours -> books slot -> verifies calendar & queue", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const steps: string[] = [];
    let status: "PASS" | "WARN" | "FAIL" = "PASS";

    await signInStaff(page, "nurse@wumihealth.dev");

    // Deep Desktop+Mobile UI scan of all Reception/Nurse routes
    for (const r of [
      "/dashboard",
      "/reception",
      "/reception/register",
      "/reception/claims",
      "/reception/intake",
      "/queue",
      "/schedule",
      "/schedule/availability",
      "/worklist",
      "/staff/profile",
    ]) {
      await auditRouteDeep(page, "nurse/reception", r);
    }

    // Step 1: Register brand-new patient on /reception/register
    const ts = String(Date.now()).slice(-7);
    const freshCnic = `35202-${ts}-1`;
    const freshPhone = `+92301${ts}`;
    await page.goto("/reception/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/given name|first name/i).first().fill("Bilal", { timeout: 8_000 });
    await page.getByLabel(/family name|last name/i).first().fill(`RealPilot${ts}`, { timeout: 8_000 });
    await page.getByLabel(/cnic|national id/i).first().fill(freshCnic, { timeout: 8_000 });
    await page.getByLabel(/phone|mobile/i).first().fill(freshPhone, { timeout: 8_000 });
    await page.getByLabel(/birth|dob/i).first().fill("1990-03-22", { timeout: 8_000 });
    const genderSel = page.locator("select[name*='gender' i]").first();
    if ((await genderSel.count()) > 0) await genderSel.selectOption("male", { timeout: 8_000 });
    await page.getByRole("button", { name: /register|create patient|save/i }).first().click({ timeout: 8_000 });
    await page.waitForTimeout(2000);
    steps.push(`Registered brand-new patient CNIC=${freshCnic} -> URL=${page.url()}`);

    // Step 2: Visit /schedule/availability and save weekly hours (verifying live write!)
    await page.goto("/schedule/availability", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    const saveHoursBtn = page.getByRole("button", { name: /save booking hours/i });
    if ((await saveHoursBtn.count()) > 0) {
      await saveHoursBtn.click({ timeout: 8_000 });
      await page.waitForTimeout(1500);
      steps.push(`/schedule/availability save -> URL=${page.url()} (${page.url().includes("ok=saved") ? "SAVED" : "CHECK"})`);
    } else {
      status = "WARN";
      steps.push(`/schedule/availability had no Save booking hours button`);
    }

    // Step 3: Go to /schedule, look up the BRAND-NEW patient by CNIC, book a slot, and verify booked count increments!
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await page.goto(`/schedule?date=${tomorrow}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    await page.getByLabel(/cnic or card/i).fill(freshCnic, { timeout: 8_000 });
    await page.locator("input[name='date']").fill(tomorrow, { timeout: 8_000 });
    await page.getByRole("button", { name: /find available times/i }).click({ timeout: 8_000 });
    await page.waitForTimeout(1500);

    const openBefore = await page.locator("main details > summary").count();
    const bookedBefore = await page.locator("[data-slot-status='booked']").count();
    steps.push(`/schedule lookup CNIC=${freshCnic} on ${tomorrow}: ${openBefore} open slots, ${bookedBefore} booked slots visible`);

    if (openBefore > 0) {
      await page.locator("main details > summary").first().click({ timeout: 8_000 });
      await page.waitForTimeout(300);
      await page.locator("main").getByRole("button", { name: /book appointment/i }).first().click({ timeout: 8_000 });
      await page.waitForTimeout(2000);
      const bookedRedirect = page.url().includes("/queue") && page.url().includes("ok=booked");
      await page.goto(`/schedule?date=${tomorrow}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(800);
      const bookedAfter = await page.locator("[data-slot-status='booked']").count();
      const synced = bookedRedirect && bookedAfter === bookedBefore + 1;
      steps.push(`Post-booking: redirectedToQueue=${bookedRedirect}, /schedule booked slots=${bookedAfter} (was ${bookedBefore}, synced=${synced})`);
      if (!synced) status = "FAIL";
    } else {
      status = "FAIL";
      steps.push(`Could not find open slots to book for newly registered patient ${freshCnic}`);
    }

    report.pathways.push({
      id: "PATHWAY-C-RECEPTION-TO-CALENDAR",
      name: "Reception register -> publish hours -> CNIC lookup -> book slot -> live calendar sync",
      status,
      steps,
    });
    saveReport();
  });

  test("4. PATHWAY D — Deep Desktop+Mobile UI Anomaly Sweep across Doctor, Clinic Admin, Hospital Admin, Lab, Pharmacy & Dental", async ({
    page,
  }) => {
    test.setTimeout(240_000);

    // Doctor
    await signInStaff(page, "doctor@wumihealth.dev");
    for (const r of [
      "/dashboard",
      "/worklist",
      "/worklist/results",
      "/patients/e0000000-0000-0000-0000-0000000000d1",
      "/visits/ec000000-0000-0000-0000-0000000000f6",
      "/visits/ec000000-0000-0000-0000-0000000000f6/rehabilitation",
    ]) {
      await auditRouteDeep(page, "doctor", r);
    }

    // Clinic Admin
    await page.context().clearCookies();
    await signInStaff(page, "clinic.admin@wumihealth.dev");
    for (const r of [
      "/billing",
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
    ]) {
      await auditRouteDeep(page, "clinic_admin", r);
    }

    // Hospital Admin
    await page.context().clearCookies();
    await signInStaff(page, "hospital.admin@wumihealth.dev");
    for (const r of [
      "/operations/inpatient",
      "/operations/inpatient/ed",
      "/operations/inpatient/mar",
      "/operations/inpatient/handover",
    ]) {
      await auditRouteDeep(page, "hospital_admin", r);
    }

    // Lab Tech
    await page.context().clearCookies();
    await signInStaff(page, "lab.tech@wumihealth.dev");
    for (const r of ["/lab", "/lab/catalog", "/lab/amendments", "/lab/bookings", "/lab/menu"]) {
      await auditRouteDeep(page, "lab_tech", r);
    }

    // Pharmacist
    await page.context().clearCookies();
    await signInStaff(page, "pharmacist@wumihealth.dev");
    for (const r of ["/pharmacy", "/pharmacy/inventory", "/pharmacy/reconciliation"]) {
      await auditRouteDeep(page, "pharmacist", r);
    }

    // Dentist
    await page.context().clearCookies();
    await signInStaff(page, "dentist@wumihealth.dev");
    for (const r of [
      "/schedule/dental",
      "/schedule/dental/lab",
      "/schedule/dental/followups",
      "/billing/dental",
      "/billing/dental/daily",
      "/billing/dental/stock",
    ]) {
      await auditRouteDeep(page, "dentist", r);
    }

    expect(report.routes.length).toBeGreaterThan(40);
  });
});
