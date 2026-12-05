import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInStaff, signInPatient } from "./support/staff";

const DEV_PATIENT_PATH = "/patients/e0000000-0000-0000-0000-0000000000d1";
const PATIENT_MESSAGES_PATH = "/patient/messages";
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

async function expectNoAxeViolationsAcrossThemes(page: Page, label: string): Promise<void> {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await settleAnimations(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    const summary = results.violations.map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} [${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join("; ")}]`,
    );
    expect(summary, `axe violations on ${label} (${theme})`).toEqual([]);
  }
}

test.describe("Care messaging and immunizations", () => {
  test("doctor records a seasonal influenza dose and messages; patient replies and sees the passport", async ({
    browser,
    baseURL,
  }: {
    browser: Browser;
    baseURL?: string;
  }) => {
    // Twelve full-page axe scans run after the two-role clinical workflow.
    test.setTimeout(8 * 60_000);
    const stamp = Date.now();
    const followUp = `E2E flu booster follow-up ${stamp}`;
    const reply = `E2E patient reply ${stamp}`;
    const today = new Date().toISOString().slice(0, 10);

    const staffContext = await browser.newContext({
      baseURL,
      storageState: EMPTY_STORAGE,
    });
    const patientContext = await browser.newContext({
      baseURL,
      storageState: EMPTY_STORAGE,
    });

    try {
      // Staff: record immunization, then send a follow-up message.
      const doctor = await staffContext.newPage();
      await signInStaff(doctor, CLINICIAN_EMAIL);
      await doctor.goto(DEV_PATIENT_PATH);
      await doctor.waitForLoadState("networkidle");

      await doctor.getByRole("tab", { name: "Ongoing care" }).click();
      await doctor.getByRole("button", { name: "Record immunization" }).click();
      const immDialog = doctor.getByRole("dialog", { name: "Record immunization" });
      await expect(immDialog).toBeVisible();
      await immDialog
        .getByLabel("Vaccine preset")
        .selectOption({ label: "Seasonal Influenza (CVX-141)" });
      await expect(immDialog.getByLabel("Vaccine code (CVX)")).toHaveValue("CVX-141");
      await immDialog.getByLabel("Dose number").fill("1");
      await immDialog.getByLabel("Administered on").fill(today);
      await immDialog.getByRole("button", { name: "Save immunization" }).click();
      await expect(immDialog).toBeHidden({ timeout: 15_000 });

      const history = doctor.getByRole("region", { name: "Immunization history" });
      await expect(history.getByText("Seasonal Influenza").first()).toBeVisible({
        timeout: 15_000,
      });

      await doctor.getByRole("tab", { name: "Messages" }).click();
      const staffThread = doctor.getByRole("region", { name: "Care messages" });
      await staffThread.getByLabel("Category", { exact: true }).selectOption("follow_up");
      await staffThread.getByLabel("Your message").fill(followUp);
      await staffThread.getByRole("button", { name: "Send message" }).click();
      await expect(staffThread.getByText(followUp)).toBeVisible({ timeout: 15_000 });

      // Patient: read the doctor's message, reply, then verify the passport entry.
      const patient = await patientContext.newPage();
      await signInPatient(patient, PATIENT_EMAIL);
      await patient.goto(PATIENT_MESSAGES_PATH);
      await patient.waitForLoadState("networkidle");

      await expect(patient.getByText(followUp)).toBeVisible({ timeout: 15_000 });
      await patient.getByLabel("Your message").fill(reply);
      await patient.getByRole("button", { name: "Send message" }).click();
      await expect(patient.getByText(reply)).toBeVisible({ timeout: 15_000 });

      await patient.goto(PATIENT_RECORDS_PATH);
      await patient.waitForLoadState("networkidle");
      await patient.getByRole("tab", { name: "Vaccinations" }).click();
      const passport = patient.getByRole("region", { name: "Immunization passport" });
      await expect(passport.getByText("Seasonal Influenza").first()).toBeVisible({
        timeout: 15_000,
      });

      // Accessibility: 0 WCAG 2.2 AA violations on every key screen, in all 4 themes.
      await expectNoAxeViolationsAcrossThemes(patient, "patient records + passport");
      await patient.goto(PATIENT_MESSAGES_PATH);
      await patient.waitForLoadState("networkidle");
      await expectNoAxeViolationsAcrossThemes(patient, "patient messages");
      await expectNoAxeViolationsAcrossThemes(doctor, "clinic patient detail");
    } finally {
      await staffContext.close();
      await patientContext.close();
    }
  });
});
