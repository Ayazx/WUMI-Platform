import { expect, test, type Page } from "@playwright/test";
import { seedQuery } from "./support/seed";

// Founder report: on "How would you like to set up your health profile?" presses answered late or not
// at all. Three causes, one check each: no feedback while the server works, a press made before the
// page's scripts load was refused (Origin: null under Referrer-Policy no-referrer), and a new
// patient's menu links loaded and then jumped back to the first onboarding question.
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

const PASSWORD = "Fresh-Patient-2026!";

async function freshPatient(page: Page) {
  const email = `feedback.${Date.now()}@wumihealth.dev`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Feedback Patient");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible({ timeout: 30_000 });
  seedQuery("UPDATE auth.users SET email_confirmed_at = now() WHERE email = :'email';", { email });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url => url.pathname === "/patient/welcome/question", { timeout: 30_000 });
}

async function freshPatientOnSetup(page: Page) {
  await freshPatient(page);
  await page.getByRole("button", { name: /No, this is my first time/ }).click();
  await page.waitForURL(url => url.pathname === "/patient/welcome/setup");
}

test("a press shows at once, before the server answers", async ({ page }) => {
  await freshPatientOnSetup(page);
  // Hold the action's answer so the pending state is observable.
  await page.route("**/patient/welcome/setup", async route => {
    if (route.request().method() === "POST") await new Promise(resolve => setTimeout(resolve, 1500));
    await route.continue();
  });
  const choice = page.getByRole("button", { name: /Set it up now/ });
  await choice.click({ noWaitAfter: true });
  await expect(choice).toHaveAttribute("aria-busy", "true", { timeout: 200 });
  await expect(page.locator("html")).toHaveAttribute("data-wumi-busy", "");
  await page.waitForURL(url => url.pathname === "/patient/welcome/identity");
  await expect(page.locator("html")).not.toHaveAttribute("data-wumi-busy", "");
});

test("a press made before the page's scripts load still goes through", async ({ page }) => {
  await freshPatientOnSetup(page);
  await page.route("**/_next/static/chunks/**", async route => {
    await new Promise(resolve => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.goto("/patient/welcome/setup", { waitUntil: "commit" });
  const choice = page.getByRole("button", { name: /My doctor will help me/ });
  await choice.waitFor();
  const response = page.waitForResponse(r => r.request().method() === "POST");
  await choice.click({ noWaitAfter: true });
  expect((await response).status()).toBeLessThan(400);
  await page.waitForURL(url => url.pathname === "/patient/welcome/identity", { timeout: 30_000 });
});

test("a new patient's menu links open their page and stay there", async ({ page }) => {
  await freshPatient(page);
  for (const path of ["/patient/card", "/patient/appointments", "/patient/find-care"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(url => url.pathname === path);
  }
  // The home page still starts the welcome flow until they answer or choose "Not now".
  await page.goto("/patient");
  await page.waitForURL(url => url.pathname.startsWith("/patient/welcome"));
});
