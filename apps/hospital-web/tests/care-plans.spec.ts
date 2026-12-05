import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInStaff, signInPatient } from "./support/staff";

const DEV_PATIENT_PATH = "/patients/e0000000-0000-0000-0000-0000000000d1";
const PATIENT_PORTAL_PATH = "/patient";
const PATIENT_RECORDS_PATH = "/patient/records";
const THEMES = ["dark", "light", "sky", "navy"] as const;

const CLINICIAN_EMAIL = process.env.E2E_CLINICIAN_EMAIL ?? "doctor@wumihealth.dev";
const PATIENT_EMAIL = process.env.E2E_PATIENT_EMAIL ?? "patient@wumihealth.dev";
const EMPTY_STORAGE = { cookies: [], origins: [] };

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("wumi-theme", t);
  }, theme);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter(
            (a) =>
              a.playState === "running" &&
              a.effect?.getComputedTiming().iterations !== Infinity,
          )
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 700)),
    ]),
  );
}

async function expectNoAxeViolations(page: Page, context: string): Promise<void> {
  await settleAnimations(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
    .analyze();
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join("; ")}]`,
  );
  expect(summary, `axe violations on ${context}`).toEqual([]);
}

test.describe("Chronic care plans", () => {
  test("clinician creates and updates a diabetes plan that the patient sees across all 4 themes", async ({
    browser,
    baseURL,
  }: {
    browser: Browser;
    baseURL?: string;
  }) => {
    // This case signs in twice and scans the complete clinician and patient records in every theme.
    test.setTimeout(6 * 60_000);
    const title = `E2E Diabetes Glycemic Control ${Date.now()}`;

    const clinicianContext = await browser.newContext({
      baseURL,
      storageState: EMPTY_STORAGE,
    });
    const patientContext = await browser.newContext({
      baseURL,
      storageState: EMPTY_STORAGE,
    });

    try {
      const clinician = await clinicianContext.newPage();
      await signInStaff(clinician, CLINICIAN_EMAIL);
      await clinician.goto(DEV_PATIENT_PATH);
      await clinician.waitForLoadState("networkidle");

      await clinician.getByRole("tab", { name: "Ongoing care" }).click();
      await clinician.getByRole("button", { name: "New care plan" }).click();
      const dialog = clinician.getByRole("dialog", { name: "New care plan" });
      await expect(dialog).toBeVisible();
      await expectNoAxeViolations(clinician, "care plan modal (dark)");

      await dialog.getByLabel("Title", { exact: true }).fill(title);
      await dialog.getByLabel("Condition ICD-10 (optional)").fill("E11.9");
      await dialog.getByLabel("Category").selectOption("diabetes");
      await dialog.getByLabel("Target metric").fill("HbA1c");
      await dialog.getByLabel("Target value").fill("< 7.0 %");
      await dialog.getByLabel("Current value (optional)").fill("7.9 %");
      await dialog.getByLabel("Review interval (days)").fill("30");
      await dialog
        .getByLabel("Care instructions")
        .fill("Take metformin daily and recheck HbA1c in 30 days.");
      await dialog.getByRole("button", { name: "Create care plan" }).click();

      await expect(dialog).toBeHidden({ timeout: 15_000 });
      const card = clinician.getByRole("article", { name: title });
      await expect(card).toBeVisible({ timeout: 15_000 });

      await card.getByText("Update progress").click();
      await card.getByLabel("New current value").fill("6.7 %");
      await card.getByRole("button", { name: "Save progress" }).click();
      await expect(card.getByText("6.7 %")).toBeVisible({ timeout: 15_000 });

      for (const theme of THEMES) {
        await setTheme(clinician, theme);
        await expectNoAxeViolations(clinician, `clinician patient detail (${theme})`);
      }

      const patient = await patientContext.newPage();
      await signInPatient(patient, PATIENT_EMAIL);
      await patient.goto(PATIENT_PORTAL_PATH);
      await patient.waitForLoadState("networkidle");

      const patientCard = patient.getByRole("region", { name: "Care plans and goals" });
      const patientPlanItem = patientCard.getByRole("listitem").filter({ hasText: title });
      await expect(patientPlanItem.getByRole("heading", { name: title })).toBeVisible({
        timeout: 15_000,
      });
      await expect(patientPlanItem.getByText("Now: 6.7 %")).toBeVisible();

      for (const theme of THEMES) {
        await setTheme(patient, theme);
        await expectNoAxeViolations(patient, `patient portal (${theme})`);
      }

      await patient.goto(PATIENT_RECORDS_PATH);
      await patient.waitForLoadState("networkidle");
      await patient.getByRole("tab", { name: "Plans & referrals" }).click();
      const recordsCard = patient.getByRole("region", { name: "Care plans and goals" });
      const recordsPlanItem = recordsCard.getByRole("listitem").filter({ hasText: title });
      await expect(recordsPlanItem.getByRole("heading", { name: title })).toBeVisible({
        timeout: 15_000,
      });
      await expect(recordsPlanItem.getByText("Now: 6.7 %")).toBeVisible();

      for (const theme of THEMES) {
        await setTheme(patient, theme);
        await expectNoAxeViolations(patient, `patient records (${theme})`);
      }
    } finally {
      await clinicianContext.close();
      await patientContext.close();
    }
  });
});
