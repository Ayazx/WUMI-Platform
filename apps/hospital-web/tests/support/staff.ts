import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

export const seedPassword = process.env.WUMI_TEST_PASSWORD ?? "Wumi@DevTest2026";

export async function signInStaff(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL(url => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

export async function signInPatient(page: Page, email = "patient@wumihealth.dev") {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url => url.pathname.startsWith("/patient"), { timeout: 30_000 });
  await expect(page.getByRole("navigation", { name: "Patient portal navigation" })).toBeVisible();
}
