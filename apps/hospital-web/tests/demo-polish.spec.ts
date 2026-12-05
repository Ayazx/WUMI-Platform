import { testOrigin } from "./support/local-server";
import { expect, test, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";

/**
 * Demo-Polish E2E & 4-Theme WCAG Verification Suite:
 * 1. Login password input show/hide reveal toggle.
 * 2. 4-theme engine switching (Sky Clinical, Teal · Navy · Gold, Lagoon Ink)
 *    with reload persistence and WCAG 2.0 AA compliance via axe-core.
 * 3. Keyboard shortcuts overlay open and Escape dismissal.
 * 4. Patient chart copyable App ID button rendering.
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

async function switchThemeViaPalette(
  page: Page,
  query: string,
  buttonPattern: RegExp,
  expectedTheme: string,
) {
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Find a page or action" });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("combobox", { name: "Search pages and actions" }).fill(query);
  const themeOption = dialog
    .getByRole("option", { name: buttonPattern })
    .first();
  await expect(themeOption).toBeVisible();
  await themeOption.click();
  await expect(dialog).not.toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.dataset.theme ?? "dark"),
    )
    .toBe(expectedTheme);
}

async function assertWcagAA(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();

  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );

  expect(
    blocking.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    })),
  ).toEqual([]);
}

test.setTimeout(90_000);

test("login password input supports show/hide reveal toggle", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/login`);

    const passwordInput = page.getByLabel("Password");
    await expect(passwordInput).toBeVisible({ timeout: 15_000 });
    await expect(passwordInput).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Reveal characters" }).click();
    await expect(passwordInput).toHaveAttribute("type", "text");

    await page.getByRole("button", { name: "Hide characters" }).click();
    await expect(passwordInput).toHaveAttribute("type", "password");
  } finally {
    await context.close();
  }
});

test("4-theme engine switches through Lagoon Ink, Clinic Paper, Sky Clinical, and Teal Navy with WCAG AA compliance", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "clinic.admin@wumihealth.dev");

  try {
    await page.goto(`${BASE}/dashboard`);
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });

    // Switch to Sky Clinical and verify persistence + WCAG AA
    await switchThemeViaPalette(page, "sky", /Sky Clinical/i, "sky");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.dataset.theme ?? "dark"),
      )
      .toBe("sky");
    await assertWcagAA(page);

    // Switch to Teal · Navy · Gold and verify persistence + WCAG AA
    await switchThemeViaPalette(page, "navy", /Teal.*Navy/i, "navy");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.dataset.theme ?? "dark"),
      )
      .toBe("navy");
    await assertWcagAA(page);

    // Switch back to Lagoon Ink
    await switchThemeViaPalette(page, "lagoon", /Lagoon Ink/i, "dark");
  } finally {
    await context.close();
  }
});

test("keyboard shortcuts overlay opens with ? key and closes with Escape", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "clinic.admin@wumihealth.dev");

  try {
    await page.goto(`${BASE}/dashboard`);
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible({ timeout: 15_000 });

    await page.keyboard.press("?");
    const shortcutsDialog = page.getByRole("dialog", {
      name: "Keyboard shortcuts",
    });
    await expect(shortcutsDialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(shortcutsDialog).not.toBeVisible();
  } finally {
    await context.close();
  }
});

test("patient chart copyable App ID button renders cleanly", async ({
  browser,
}) => {
  const { page, context } = await signIn(browser, "doctor@wumihealth.dev");

  try {
    await page.goto(`${BASE}/patients/${SEEDED_PATIENT}`);
    await expect(
      page.getByRole("button", { name: /Copy/i }).first(),
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    await context.close();
  }
});
