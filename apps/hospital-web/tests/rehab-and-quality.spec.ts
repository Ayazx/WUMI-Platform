import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInStaff } from "./support/staff";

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

test.describe("Allied care rehabilitation & private quality measures", () => {
  test("staff views /operations/quality and /visits/[id]/rehabilitation with 4-theme WCAG 2.2 AA", async ({
    page,
  }) => {
    await signInStaff(page, "doctor@wumihealth.dev");

    await page.goto("/operations/quality");
    await expect(
      page.getByRole("heading", { name: "Private quality measures & incident follow-through" }),
    ).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/operations/quality");

    await page.goto("/visits/ec000000-0000-0000-0000-0000000000f6/rehabilitation");
    await expect(
      page.getByRole("heading", { name: "Rehabilitation care plan" }),
    ).toBeVisible();
    await expectNoAxeViolationsAcrossThemes(page, "/visits/[id]/rehabilitation");
  });
});
