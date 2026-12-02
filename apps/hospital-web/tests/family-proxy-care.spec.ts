import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInPatient } from "./support/staff";

const FAMILY_PATH = "/patient/family";
const THEMES = ["dark", "light", "sky", "navy"] as const;

const SEEDED_DEPENDENT = "Amina Patient";
const DEPENDENT_GIVEN = "Zainab";
const DEPENDENT_FAMILY = "Test";
const DEPENDENT_FULL = `${DEPENDENT_GIVEN} ${DEPENDENT_FAMILY}`;

test.use({ storageState: { cookies: [], origins: [] } });

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

async function waitForFiniteAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

async function expectNoAxeViolationsAcrossThemes(page: Page, label: string): Promise<void> {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await waitForFiniteAnimations(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help}`);
    expect(summary, `axe violations on ${label} (${theme})`).toEqual([]);
  }
}

test.describe("Family proxy care", () => {
  test("patient sees seeded dependent, adds a child dependent, checks 4-theme axe, and removes only the new link", async ({
    page,
  }) => {
    await signInPatient(page);
    await page.goto(FAMILY_PATH);
    await expect(page.getByRole("heading", { name: "Family & Dependents" })).toBeVisible();

    const dependentsRegion = page.getByRole("region", { name: "Dependents I manage" });
    const seededCard = dependentsRegion
      .getByRole("listitem")
      .filter({ hasText: SEEDED_DEPENDENT })
      .first();
    await expect(seededCard.getByRole("heading", { name: SEEDED_DEPENDENT })).toBeVisible();
    await expect(seededCard.getByText(/^WMH-/).first()).toBeVisible();
    await expect(seededCard.getByText("2021-05-14")).toBeVisible();

    const cardsBefore = await dependentsRegion.getByRole("listitem").count();

    await page.getByRole("button", { name: "Add family dependent" }).click();
    const dialog = page.getByRole("dialog", { name: "Add family dependent" });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Given name").fill(DEPENDENT_GIVEN);
    await dialog.getByLabel("Family name").fill(DEPENDENT_FAMILY);
    await dialog.getByLabel("Gender").selectOption("female");
    await dialog.getByLabel("Birth date").fill("2022-03-15");
    await dialog.getByLabel("Relationship to you").selectOption("child");
    await dialog.getByRole("button", { name: "Save dependent" }).click();
    await expect(dialog).toBeHidden();

    const card = dependentsRegion
      .getByRole("listitem")
      .filter({ hasText: DEPENDENT_FULL })
      .first();
    await expect(card.getByRole("heading", { name: DEPENDENT_FULL })).toBeVisible();
    await expect(card.getByText(/^WMH-/).first()).toBeVisible();
    await expect(card.getByText("2022-03-15")).toBeVisible();

    await expectNoAxeViolationsAcrossThemes(page, "patient family (dependents)");

    await card.getByRole("button", { name: `Remove link to ${DEPENDENT_FULL}` }).click();
    await expect(dependentsRegion.getByRole("listitem")).toHaveCount(cardsBefore);
    await expect(seededCard.getByRole("heading", { name: SEEDED_DEPENDENT })).toBeVisible();
  });
});
