import { testOrigin } from "./support/local-server";
import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";

/**
 * Next-Wave E2E Suite:
 * 1. Executive dashboard telemetry KPIs, 14-day SVG chart, diagnostics gauges, and governance panel.
 * 2. Global Cmd+K command palette route filter, theme toggle, and notification bell popover.
 * 3. Clinician vitals recording and coded ICD-10 diagnosis entry on a patient chart.
 * 4. Clinic admin staff detail step-up permission override console and role default permissions.
 */

const BASE = testOrigin;
const PASSWORD = "Wumi@DevTest2026";
const SEEDED_PATIENT = "e0000000-0000-0000-0000-0000000000d1";

async function signIn(browser: Browser, email: string) {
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
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], {
    encoding: "utf8",
  }).trim();
  await page.getByPlaceholder("000000").fill(code);
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 30_000,
  });
  return { page, context };
}

test.setTimeout(90_000);

test("executive dashboard renders telemetry KPIs, 14-day SVG chart, diagnostics gauges, and governance panel", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "clinic.admin@wumihealth.dev");

  try {
    await page.goto(`${BASE}/dashboard`);
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });

    // 4 KPI cards in StatGrid
    await expect(page.getByText("Revenue collected").first()).toBeVisible();
    await expect(page.getByText("Active consents").first()).toBeVisible();
    await expect(page.getByText("Reports and prescriptions completed")).toBeVisible();
    await expect(page.getByText("Incidents and access reviews")).toBeVisible();

    // 14-day SVG chart
    await expect(
      page.getByRole("heading", { name: "Appointments and visits · 14 days" }),
    ).toBeVisible();
    const activityChart = page.locator(
      'svg[role="img"][aria-label*="14-day patient flow"]',
    );
    await expect(activityChart).toBeVisible();

    // Revenue & Rails Breakdown
    await expect(
      page.getByRole("heading", { name: "Collections and settlements" }),
    ).toBeVisible();

    // Diagnostics & Clinical Safety + radial SVG gauges
    await expect(
      page.getByRole("heading", { name: "Laboratory and pharmacy" }),
    ).toBeVisible();
    await expect(
      page.locator('svg[role="img"][aria-label*="Released vs. Pending"]'),
    ).toBeVisible();
    await expect(
      page.locator('svg[role="img"][aria-label*="Dispensed vs. Pending"]'),
    ).toBeVisible();

    // Consent & Audit Governance panel
    await expect(
      page.getByRole("heading", { name: "Consent and access reviews" }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("global Cmd+K command palette filters routes, toggles theme, and notification bell opens", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "clinic.admin@wumihealth.dev");

  try {
    await page.goto(`${BASE}/dashboard`);
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });

    // Open command palette via Quick jump button
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Find a page or action" });
    await expect(dialog).toBeVisible();

    // Filter for billing and navigate
    const filterInput = dialog.getByRole("combobox", { name: "Search pages and actions" });
    await filterInput.fill("billing");
    const billingOption = dialog.getByRole("option", { name: /Invoices/ });
    await expect(billingOption).toBeVisible();
    await billingOption.click();
    await expect(page).toHaveURL(/\/billing(?:\?|$)/, { timeout: 15_000 });
    await expect(dialog).not.toBeVisible();

    // Re-open with Meta+k and switch theme
    const themeBefore = await page.evaluate(
      () => document.documentElement.dataset.theme ?? "dark",
    );
    const expectedTheme = themeBefore === "light" ? "dark" : "light";
    const expectedThemeName =
      expectedTheme === "light" ? /Use Clinic Paper theme/i : /Use Lagoon Ink theme/i;
    await page.keyboard.press("Meta+k");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("combobox", { name: "Search pages and actions" }).fill("theme");
    const themeAction = dialog.getByRole("option", {
      name: expectedThemeName,
    });
    await expect(themeAction).toBeVisible();
    await themeAction.click();
    await expect(dialog).not.toBeVisible();

    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.dataset.theme ?? "dark"),
      )
      .toBe(expectedTheme);

    // Re-open with Meta+k and dismiss with Escape
    await page.keyboard.press("Meta+k");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();

    // Open Notification bell popover
    const bellButton = page.getByRole("button", { name: /^Notifications/i });
    await expect(bellButton).toBeVisible();
    await bellButton.click();
    const notifPopover = page.getByRole("dialog", { name: "Notifications" });
    await expect(notifPopover).toBeVisible();
    await expect(notifPopover.getByText(/All read|\d+ unread/i)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notifPopover).not.toBeVisible();
  } finally {
    await context.close();
  }
});

test("doctor records vitals and coded ICD-10 diagnosis on patient chart", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "doctor@wumihealth.dev");

  try {
    await page.goto(`${BASE}/patients/${SEEDED_PATIENT}`);
    await expect(
      page.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ }),
      "No open encounter for the seeded patient — run `npx supabase db reset`.",
    ).toBeVisible({ timeout: 15_000 });

    // Record vitals
    await page.locator("summary").filter({ hasText: /^Vitals$/ }).click();
    await page.getByLabel("Systolic BP (mmHg)").fill("122");
    await page.getByLabel("Diastolic BP (mmHg)").fill("78");
    await page.getByLabel("Pulse (beats/min)").fill("74");
    await page.getByRole("button", { name: "Record vitals" }).click();
    await expect(page.getByRole("status").first()).toContainText(
      "Vitals recorded.",
      { timeout: 15_000 },
    );

    // Record coded ICD-10 diagnosis
    await page.locator("summary").filter({ hasText: /^Diagnosis$/ }).click();
    // Typing shows the matches as an open list instead of hiding them in a closed dropdown.
    await page.getByRole("searchbox", { name: "Find an ICD-10 diagnosis" }).fill("J06");
    await expect(page.getByLabel("ICD-10 diagnosis", { exact: true })).toHaveAttribute("size", "2");
    await expect(page.getByLabel("ICD-10 diagnosis", { exact: true })).toHaveValue("");
    await page
      .getByLabel("ICD-10 diagnosis", { exact: true })
      .selectOption("J06.9|Acute upper respiratory infection, unspecified");
    await page
      .getByLabel("Diagnosis note")
      .fill("Acute upper respiratory symptoms for 2 days, afebrile.");
    await page.getByRole("button", { name: "Add diagnosis" }).click();
    await expect(page.getByRole("status").first()).toContainText(
      "Diagnosis recorded.",
      { timeout: 15_000 },
    );
  } finally {
    await context.close();
  }
});

test("clinic admin inspects staff detail step-up permission override console and role defaults", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "clinic.admin@wumihealth.dev");

  try {
    await page.goto(`${BASE}/staff`);
    await expect(
      page.getByRole("heading", { name: "Staff & invites" }),
    ).toBeVisible({ timeout: 15_000 });

    // Role permission catalog on /staff
    await expect(
      page.getByRole("heading", { name: "What each role can do" }),
    ).toBeVisible();

    // Open a staff member detail page
    const doctorLink = page.locator('a[href^="/staff/"]', {
      hasText: "doctor@wumihealth.dev",
    });
    const staffLink =
      (await doctorLink.count()) > 0
        ? doctorLink.first()
        : page.locator('a[href^="/staff/"]').first();
    await expect(staffLink).toBeVisible({ timeout: 15_000 });
    await staffLink.click();
    await expect(page).toHaveURL(/\/staff\/[0-9a-f-]{36}$/i, {
      timeout: 15_000,
    });

    // Active permission overrides & Apply permission override console
    await expect(
      page.getByRole("heading", { name: /Active permission overrides/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Apply permission override" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Review permission change" }).click();
    const review = page.getByRole("dialog", { name: "Review permission change" });
    const password = review.getByLabel("Confirm with your account password");
    await expect(password).toBeVisible();
    await expect(password).toHaveAttribute("type", "password");
    await expect(review.getByRole("button", { name: "Save permission change" })).toBeVisible();
    await review.getByRole("button", { name: "Back to details" }).click();

    // Role default permission chips
    await expect(
      page.getByRole("heading", { name: /Default permissions for/i }),
    ).toBeVisible();
    const roleDefaultsSection = page.locator(
      'section[aria-labelledby="role-defaults-heading"]',
    );
    const defaultChips = roleDefaultsSection.locator("span.font-mono");
    await expect(defaultChips.first()).toBeVisible();
    expect(await defaultChips.count()).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
