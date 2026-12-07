import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signInPatient } from "./support/staff";
import { seedQuery } from "./support/seed";

const FAMILY_PATH = "/patient/family";
const THEMES = ["dark", "light", "sky", "navy"] as const;

test.use({ storageState: { cookies: [], origins: [] } });

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((t) => {
    document.documentElement.setAttribute("data-theme", t);
  }, theme);
}

async function waitForFiniteAnimations(page: Page): Promise<void> {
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
    const seeded = JSON.parse(seedQuery(`SELECT json_build_object(
      'name', concat_ws(' ', p.given_name, p.family_name), 'birthDate', p.birth_date, 'appId', p.app_id)
      FROM public.patients p
      JOIN public.patient_relationships r ON r.patient_id = p.id
      JOIN auth.users u ON u.id = r.proxy_user_id
      WHERE p.id = 'c9000000-0000-0000-0000-000000000001'
        AND u.email = 'patient@wumihealth.dev' AND r.status = 'active'
      LIMIT 1`)) as { name: string; birthDate: string; appId: string };
    const given = "Zainab";
    const family = `Test${Date.now()}`;
    const fullName = `${given} ${family}`;
    await signInPatient(page);
    await page.goto(FAMILY_PATH);
    await expect(page.getByRole("heading", { name: "Family and caregivers" })).toBeVisible();

    const dependentsRegion = page.getByRole("region", { name: "Dependents I manage" });
    const seededCard = dependentsRegion
      .getByRole("listitem")
      .filter({ hasText: seeded.name })
      .first();
    await expect(seededCard.getByRole("heading", { name: seeded.name })).toBeVisible();
    await expect(seededCard.getByText(seeded.appId, { exact: true })).toBeVisible();
    await expect(seededCard.getByText(seeded.birthDate, { exact: true })).toBeVisible();

    const cardsBefore = await dependentsRegion.getByRole("listitem").count();

    await page.getByRole("button", { name: "Add family dependent" }).click();
    const dialog = page.getByRole("dialog", { name: "Add family dependent" });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Given name").fill(given);
    await dialog.getByLabel("Family name").fill(family);
    await dialog.getByLabel("Gender").selectOption("female");
    await dialog.getByLabel("Birth date").fill("2022-03-15");
    await dialog.getByLabel("Relationship to you").selectOption("child");
    await dialog.getByRole("button", { name: "Save dependent" }).click();
    await expect(dialog).toBeHidden();

    const card = dependentsRegion
      .getByRole("listitem")
      .filter({ hasText: fullName })
      .first();
    await expect(card.getByRole("heading", { name: fullName })).toBeVisible();
    await expect(card.getByText(/^WMH-/).first()).toBeVisible();
    await expect(card.getByText("2022-03-15")).toBeVisible();

    await expectNoAxeViolationsAcrossThemes(page, "patient family (dependents)");

    await card.getByText("Remove dependent link", { exact: true }).click();
    await card.getByRole("button", { name: `Remove link to ${fullName}` }).click();
    await expect(dependentsRegion.getByRole("listitem")).toHaveCount(cardsBefore);
    await expect(seededCard.getByRole("heading", { name: seeded.name })).toBeVisible();
  });
});
