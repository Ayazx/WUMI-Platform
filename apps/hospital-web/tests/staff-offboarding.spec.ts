import { expect, test, type Browser, type Page } from "@playwright/test";
import { seedQuery } from "./support/seed";
import { seedPassword, signInStaff } from "./support/staff";

// Wave 13 T8 WP-2 (G-026): a clinic admin changes a staff member's role and ends their access.
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const DEV_CLINIC = "00000000-0000-0000-0000-0000000000c1";
const NURSE_PASSWORD = "Leaver-Nurse-2026!";

async function newPage(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  return { context, page: await context.newPage() };
}

async function signInLeaver(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(NURSE_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
}

/** A disposable nurse at the Dev Clinic, so the seeded nurse other specs rely on is never ended. */
async function createDisposableNurse(page: Page, email: string): Promise<string> {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Leaver Nurse");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(NURSE_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible({ timeout: 30_000 });
  return seedQuery(
    `UPDATE auth.users SET email_confirmed_at = now() WHERE email = :'email';
     UPDATE authz.user_coarse_roles SET role = 'nurse', status = 'active'
      WHERE user_id = (SELECT id FROM auth.users WHERE email = :'email');
     INSERT INTO public.facility_memberships (user_id, facility_id, role)
     SELECT id, :'facility'::uuid, 'nurse' FROM auth.users WHERE email = :'email';
     SELECT id FROM auth.users WHERE email = :'email';`,
    { email, facility: DEV_CLINIC },
  );
}

async function confirmInDialog(page: Page, button: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Confirm with your account password").fill(seedPassword);
  await dialog.getByRole("button", { name: button, exact: true }).click();
}

test("clinic admin changes a nurse's role, then ends their access; the leaver lands on /patient", async ({ browser }) => {
  const email = `leaver.nurse.${Date.now()}@wumihealth.dev`;
  const leaver = await newPage(browser);
  const admin = await newPage(browser);

  try {
    const nurseId = await createDisposableNurse(leaver.page, email);
    expect(nurseId).toMatch(/^[0-9a-f-]{36}$/);

    await signInLeaver(leaver.page, email);
    await leaver.page.goto("/dashboard");
    await expect(leaver.page).not.toHaveURL(/\/patient/);

    await signInStaff(admin.page, "clinic.admin@wumihealth.dev");
    await admin.page.goto(`/staff/${nurseId}`);
    const access = admin.page.locator('section[aria-labelledby="facility-access-heading"]');
    await expect(access).toBeVisible();

    // Change role.
    await access.getByLabel(/^Role \(now /).selectOption("doctor");
    await access.getByRole("button", { name: "Change role" }).click();
    await confirmInDialog(admin.page, "Change role");
    await expect(admin.page.locator('[role="status"]', { hasText: "Role changed" })).toBeVisible({ timeout: 15_000 });
    await expect(access.getByText("Role (now Doctor)")).toBeVisible();
    await admin.page.goto("/staff");
    await expect(admin.page.locator("tr", { hasText: email }).first()).toContainText(/doctor/i);

    // End access.
    await admin.page.goto(`/staff/${nurseId}`);
    await access.getByRole("button", { name: "End access at this facility" }).click();
    const dialog = admin.page.getByRole("dialog");
    await expect(dialog).toContainText("Leaver Nurse");
    await expect(dialog).toContainText("They will be signed out of this facility now");
    await confirmInDialog(admin.page, "End access");
    await expect(admin.page.locator('[role="status"]', { hasText: "Access ended" })).toBeVisible({ timeout: 15_000 });
    await expect(admin.page.getByText(/No longer on staff at/)).toBeVisible();

    // The staff list no longer offers them (api_list_admin_users is scoped to active members).
    await admin.page.goto("/staff");
    await expect(admin.page.locator("tr", { hasText: email })).toHaveCount(0);

    // The leaver's next request: their sessions were revoked, and once signed in again they have no facility.
    await leaver.page.goto("/dashboard");
    if (new URL(leaver.page.url()).pathname.startsWith("/login")) await signInLeaver(leaver.page, email);
    await leaver.page.goto("/dashboard");
    await leaver.page.waitForURL((url) => url.pathname.startsWith("/patient"), { timeout: 15_000 });
  } finally {
    await Promise.all([leaver.context.close(), admin.context.close()].map((p) => p.catch(() => undefined)));
  }
});

test("an admin's own staff page offers no role change or end access", async ({ page }) => {
  await signInStaff(page, "clinic.admin@wumihealth.dev");
  const adminId = seedQuery("SELECT id FROM auth.users WHERE email = 'clinic.admin@wumihealth.dev';");
  await page.goto(`/staff/${adminId}`);
  await expect(page.getByRole("button", { name: "End access at this facility" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change role" })).toHaveCount(0);
});
