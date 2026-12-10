import { testOrigin } from "./support/local-server";
/* Diagnosis picker (ICD-10, ICD-10-CM, ICD-11): needs the seeded local stack, like next-wave.spec.ts. */
import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";

const BASE = testOrigin;
const SEEDED_PATIENT = "e0000000-0000-0000-0000-0000000000d1";

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("Wumi@DevTest2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" }).trim();
  await page.getByPlaceholder("000000").fill(code);
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return { page, context };
}

test("diagnosis picker: Enter picks the top match, and an ICD-11 pick saves with its ICD-10 alternative", async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, context } = await signIn(browser, "doctor@wumihealth.dev");
  try {
    await page.goto(`${BASE}/patients/${SEEDED_PATIENT}`);
    await expect(page.getByRole("button", { name: /^(Save visit note|Start visit and save note)$/ })).toBeVisible({ timeout: 15_000 });
    await page.locator("summary").filter({ hasText: /^Vitals$/ }).click();
    await page.getByLabel("Systolic BP (mmHg)").fill("122");
    await page.getByLabel("Diastolic BP (mmHg)").fill("78");
    await page.getByLabel("Pulse (beats/min)").fill("74");
    await page.getByRole("button", { name: "Record vitals" }).click();
    await expect(page.getByRole("status").first()).toContainText("Vitals recorded.", { timeout: 15_000 });
    await page.locator("summary").filter({ hasText: /^Diagnosis/ }).click();
    const search = page.getByRole("searchbox", { name: "Find a diagnosis by name or code" });
    const select = page.getByRole("combobox", { name: "Diagnosis code" });

    await search.fill("dengue");
    await expect(select.locator("option", { hasText: "A90 — Dengue fever" })).toHaveCount(2, { timeout: 10_000 });
    await search.press("Enter");
    await expect(select).toHaveValue("A90|Dengue fever [classical dengue]");
    // Enter in the search box must not have submitted the form.
    await expect(page.getByRole("status").filter({ hasText: "Diagnosis recorded." })).toHaveCount(0);

    await search.fill("1D2");
    await expect(select.locator("option", { hasText: "(ICD-11)" }).first()).toBeAttached({ timeout: 10_000 });
    await search.press("Enter");
    await expect(select).toHaveValue("1D20|Dengue without warning signs|icd-11");

    await page.getByLabel("Diagnosis note (optional)").fill("picker check");
    await page.getByRole("button", { name: "Add diagnosis" }).click();
    await expect(page.getByRole("status").first()).toContainText("Diagnosis recorded.", { timeout: 15_000 });
    const row = page.locator("li").filter({ hasText: "Recorded in error" }).filter({ hasText: "(ICD-11)" }).first();
    await expect(row).toContainText("(ICD-11)");
    await expect(row).toContainText("Also ICD-10 A97.0");
  } finally {
    await context.close();
  }
});
