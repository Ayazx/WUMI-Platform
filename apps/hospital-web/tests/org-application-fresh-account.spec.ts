import { expect, test, type Page } from "@playwright/test";
import { seedQuery } from "./support/seed";
import { signInStaff } from "./support/staff";

// Wave 13 T8 WP-1 (G-025): a brand-new account reaches the organization application.
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

const PASSWORD = "Fresh-Owner-2026!";

async function signInFresh(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/patient"), { timeout: 30_000 });
}

test("fresh signup reaches /onboarding/register-organization, submits, and stays a patient", async ({ page }) => {
  const ts = Date.now();
  const email = `fresh.owner.${ts}@wumihealth.dev`;
  const orgName = `Fresh Owner Clinic ${ts}`;
  const legalRegNo = `PHC-FRESH-${ts}`;

  try {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Fresh Owner");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible({ timeout: 30_000 });
    // Local stack has email confirmation on; confirm the address the way the emailed link would.
    seedQuery("UPDATE auth.users SET email_confirmed_at = now() WHERE email = :'email';", { email });

    await signInFresh(page, email);

    // The staff shell still sends a no-facility account to the patient portal.
    await page.goto("/dashboard");
    await page.waitForURL((url) => url.pathname.startsWith("/patient"), { timeout: 15_000 });

    // The application itself is reachable (no redirect).
    await page.goto("/onboarding/register-organization");
    await expect(page).toHaveURL((url) => url.pathname === "/onboarding/register-organization");
    await expect(page.getByRole("heading", { name: "Register organization" })).toBeVisible();
    await expect(
      page.getByText("Register the facility you own or manage. Wumi checks it before it goes live."),
    ).toBeVisible();

    await page.getByLabel("Organization legal name").fill(orgName);
    await page.getByLabel("Registration / license number").fill(legalRegNo);
    await page.getByLabel("Primary facility name").fill(`${orgName} Main`);
    await page.getByLabel("Facility type").selectOption("clinic");
    await page.getByLabel("City").fill("Lahore");
    await page.getByRole("button", { name: "Review application" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Submit application" }).click();

    const received = page.locator('[role="status"]', { hasText: "Application received." });
    await expect(received).toBeVisible({ timeout: 15_000 });
    await expect(received).toContainText(/pending/i);
    await expect(page.locator("tr", { hasText: orgName }).first()).toContainText(/pending/i);

    // Still a patient until approval.
    await page.goto("/dashboard");
    await page.waitForURL((url) => url.pathname.startsWith("/patient"), { timeout: 15_000 });
  } finally {
    try {
      seedQuery(
        `DELETE FROM public.facilities WHERE organization_id IN (SELECT id FROM public.organizations WHERE legal_registration_no = :'reg');
         DELETE FROM public.organizations WHERE legal_registration_no = :'reg';`,
        { reg: legalRegNo },
      );
    } catch {
      // Database unavailable during teardown.
    }
  }
});

test("an existing clinic admin still reaches the application", async ({ page }) => {
  await signInStaff(page, "clinic.admin@wumihealth.dev");
  await page.goto("/onboarding/register-organization");
  await expect(page).toHaveURL((url) => url.pathname === "/onboarding/register-organization");
  await expect(page.getByRole("heading", { name: "Register organization" })).toBeVisible();
  await expect(page.getByText("Register the facility you own or manage.")).toHaveCount(0);
});
