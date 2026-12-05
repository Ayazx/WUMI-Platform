import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInPatient, signInStaff } from "./support/staff";

const PATIENT_MEDICATIONS_PATH = "/patient/medications";
const PATIENT_CHART_PATH = "/patients/e0000000-0000-0000-0000-0000000000d1";
const PHARMACY_PATH = "/pharmacy";
const THEMES = ["dark", "light", "sky", "navy"] as const;
const MOBILE_WIDTH = 390;
const EMPTY_STORAGE = { cookies: [], origins: [] };

// Patient tests must start unauthenticated so they never collide with doctor tests/.auth/state.json.
test.use({ storageState: EMPTY_STORAGE });

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

/** Wait for finite CSS entrance animations to settle so axe measures the resting state. */
async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
  });
}

async function expectNoAxeViolationsAcrossThemes(page: Page, label: string): Promise<void> {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await settleAnimations(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help}`);
    expect(summary, `axe violations on ${label} (${theme})`).toEqual([]);
  }
}

test.describe("Prescription refills and medication adherence", () => {
  test("patient logs a taken check-in on /patient/medications with no console errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await signInPatient(page);
    await page.goto(PATIENT_MEDICATIONS_PATH);
    await page.waitForLoadState("networkidle");
    await settleAnimations(page);

    const pulse = page.getByRole("region", { name: "Adherence pulse" });
    await expect(pulse).toBeVisible();

    const takenButton = page.getByRole("region", { name: "Current prescriptions" }).locator("button:not([disabled])", { hasText: "Log taken" }).first();
    await expect(takenButton).toBeVisible();
    await takenButton.click();

    await expect(page.getByRole("status").filter({ hasText: "Check-in saved" })).toBeVisible();
    await expect(pulse.getByText(/day streak/)).toBeVisible();

    expect(consoleErrors, "console errors on medication check-in").toEqual([]);
  });

  test("patient requests a refill and clinician approves it on patient chart while pharmacy shows refill queue", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const refillNote = `E2E refill ${Date.now()}: running low, 3 days remaining`;

    const patientContext = await browser.newContext({ baseURL, storageState: EMPTY_STORAGE });
    const doctorContext = await browser.newContext({ baseURL, storageState: EMPTY_STORAGE });
    const pharmacistContext = await browser.newContext({ baseURL, storageState: EMPTY_STORAGE });

    try {
      const patient = await patientContext.newPage();
      await signInPatient(patient);
      await patient.goto(PATIENT_MEDICATIONS_PATH);
      await pageWait(patient);

      const refillsRegion = patient.getByRole("region", { name: "Current prescriptions" });
      await expect(refillsRegion).toBeVisible();

      const requestButton = refillsRegion
        .locator("button:not([disabled])", { hasText: "Request refill" })
        .first();
      await expect(requestButton).toBeVisible();
      await requestButton.click();

      const dialog = patient.getByRole("dialog", { name: "Request refill" });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel(/Note for your clinic/).fill(refillNote);
      await dialog.getByRole("button", { name: "Send refill request" }).click();
      await expect(dialog).toBeHidden();
      await expect(refillsRegion.getByText(refillNote)).toBeVisible();

      const doctor = await doctorContext.newPage();
      await signInStaff(doctor, "doctor@wumihealth.dev");
      await doctor.goto(PATIENT_CHART_PATH);
      await pageWait(doctor);

      await doctor.getByRole("tab", { name: "Ongoing care" }).click();
      const queue = doctor.getByRole("region", { name: "Refill requests awaiting review" });
      await expect(queue).toBeVisible();
      const item = queue.getByRole("article").filter({ hasText: refillNote }).first();
      await expect(item).toBeVisible();
      await item.getByRole("button", { name: "Approve refill (+1)" }).click();

      await expect(queue.getByRole("status")).toContainText("Refill approved");
      await expect(queue.getByRole("article").filter({ hasText: refillNote })).toHaveCount(0, { timeout: 30_000 });

      const pharmacist = await pharmacistContext.newPage();
      await signInStaff(pharmacist, "pharmacist@wumihealth.dev");
      await pharmacist.goto(PHARMACY_PATH);
      await pageWait(pharmacist);
      await pharmacist.getByRole("link", { name: /refill requests/i }).click();
      await expect(pharmacist.getByRole("region", { name: "Refill requests awaiting review" })).toBeVisible();
    } finally {
      await patientContext.close();
      await doctorContext.close();
      await pharmacistContext.close();
    }
  });

  test("medication page passes axe across 4 themes with no 390px horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: MOBILE_WIDTH, height: 844 });
    await signInPatient(page);
    await page.goto(PATIENT_MEDICATIONS_PATH);
    await pageWait(page);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, "horizontal overflow at 390px").toBeLessThanOrEqual(MOBILE_WIDTH);

    await expectNoAxeViolationsAcrossThemes(page, "patient medications (refills and adherence)");
  });
});

async function pageWait(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await settleAnimations(page);
}
