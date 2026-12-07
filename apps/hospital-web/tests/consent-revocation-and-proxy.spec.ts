import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInPatient } from "./support/staff";

const THEMES = ["dark", "light", "sky", "navy"] as const;

test.use({ storageState: { cookies: [], origins: [] } });

async function expectNoAxeViolationsAcrossThemes(page: Page, label: string): Promise<void> {
  for (const theme of THEMES) {
    await page.evaluate((t) => {
      document.documentElement.setAttribute("data-theme", t);
    }, theme);
    await page.evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
        new Promise((resolve) => setTimeout(resolve, 500)),
      ]),
    );
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    const blocking = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(
      blocking.map((v) => `${v.id}: ${v.help}`),
      `axe violations on ${label} (${theme})`,
    ).toEqual([]);
  }
}

test.describe("Consent revocation, proxy confidentiality, symptom check & feedback", () => {
  test("patient routes render fail-closed guidance and pass 4-theme WCAG 2.2 AA", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await signInPatient(page);

    await page.goto("/patient/consents");
    await expect(page.getByRole("heading", { name: "Record sharing" })).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/patient/consents");

    await page.goto("/patient/family");
    await expect(page.getByRole("heading", { name: "Family and caregivers" })).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/patient/family");

    // wave13:T5 — /patient/symptom-check now redirects to Find care (the symptom navigator).
    await page.goto("/patient/symptom-check");
    await expect(page).toHaveURL(/\/patient\/find-care/);
    await expect(page.getByRole("heading", { name: "Find the right care" })).toBeVisible();
    await expect(page.getByLabel("None of these are happening")).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/patient/find-care");

    await page.goto("/patient/feedback");
    await expect(
      page.getByRole("heading", { name: "Feedback and assisted support" }),
    ).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/patient/feedback");
  });
});
