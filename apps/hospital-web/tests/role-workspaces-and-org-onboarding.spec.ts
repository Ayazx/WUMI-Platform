import { testOrigin } from "./support/local-server";
import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { execFileSync } from "node:child_process";

const BASE = testOrigin;
const PASSWORD = "Wumi@DevTest2026";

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
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" }).trim();
  await page.getByPlaceholder("000000").fill(code);
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return { page, context };
}

function cleanupOrganizationByRegNo(legalRegNo: string) {
  const escaped = legalRegNo.replace(/'/g, "''");
  const sql = `
    DELETE FROM public.staff_invites
     WHERE organization_id IN (
       SELECT id FROM public.organizations WHERE legal_registration_no = '${escaped}'
     );
    DELETE FROM public.facility_memberships
     WHERE facility_id IN (
       SELECT f.id
         FROM public.facilities f
         JOIN public.organizations o ON o.id = f.organization_id
        WHERE o.legal_registration_no = '${escaped}'
     );
    DELETE FROM public.facilities
     WHERE organization_id IN (
       SELECT id FROM public.organizations WHERE legal_registration_no = '${escaped}'
     );
    DELETE FROM public.organizations
     WHERE legal_registration_no = '${escaped}';
  `;
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_wumi-health",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-q",
      "-c",
      sql,
    ],
    { encoding: "utf8" },
  );
}

test.setTimeout(120_000);

test("every staff role sees its own distinct workspace on / (zero dead tiles)", async ({
  browser,
}) => {
  const roleWorkspaces: ReadonlyArray<{ email: string; heading: string }> = [
    { email: "nurse@wumihealth.dev", heading: "Front desk" },
    { email: "doctor@wumihealth.dev", heading: "Clinical workspace" },
    { email: "lab.tech@wumihealth.dev", heading: "Laboratory" },
    { email: "pharmacist@wumihealth.dev", heading: "Pharmacy" },
    { email: "clinic.admin@wumihealth.dev", heading: "Clinic administration" },
    { email: "superadmin@wumihealth.dev", heading: "Platform administration" },
  ];

  for (const { email, heading } of roleWorkspaces) {
    const { page, context } = await signIn(browser, email);
    try {
      await page.goto(`${BASE}/`);
      await expect(
        page.locator("header").getByText(heading, { exact: true }),
        `Expected workspace eyebrow "${heading}" for ${email}`,
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("header").getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(/Not open to this role/i)).toHaveCount(0);
    } finally {
      await context.close().catch(() => undefined);
    }
  }
});

test('organization onboarding ("Smile Center Dental Clinic") -> super_admin approval -> staff invite', async ({
  browser,
}) => {
  const ts = Date.now();
  const orgName = `Smile Center Dental ${ts}`;
  const legalRegNo = `PHC-DENTAL-${ts}`;
  const facilityName = `Smile Center Dental Clinic ${ts}`;
  const docRef = `PMDC-CERT-${ts}.pdf`;

  const contexts: BrowserContext[] = [];
  const track = <T extends { context: BrowserContext }>(session: T) => {
    contexts.push(session.context);
    return session;
  };

  try {
    // 1. Clinic admin submits new organization onboarding application
    const { page: admin } = track(await signIn(browser, "clinic.admin@wumihealth.dev"));
    await admin.goto(`${BASE}/onboarding/register-organization`);
    await expect(admin.getByRole("heading", { name: "Register organization" })).toBeVisible();

    await admin.getByLabel("Organization legal name").fill(orgName);
    await admin.getByLabel("Registration / license number").fill(legalRegNo);
    await admin.getByLabel("Primary facility name").fill(facilityName);
    await admin.getByLabel("Facility type").selectOption("dental");
    await admin.getByLabel("City").fill("Lahore");
    await admin.getByLabel("Verification document reference").fill(docRef);
    await admin.getByRole("button", { name: "Review application" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Submit application" }).click();

    await expect(
      admin.locator('[role="status"]', { hasText: "Organization application submitted." }),
    ).toBeVisible({ timeout: 15_000 });

    const pendingRow = admin.locator("tr", { hasText: orgName }).first();
    await expect(pendingRow).toBeVisible({ timeout: 15_000 });
    await expect(pendingRow).toContainText(facilityName);
    await expect(pendingRow).toContainText(legalRegNo);
    await expect(pendingRow.getByText(/pending/i)).toBeVisible();

    // 2. Nurse cannot review or approve organizations on /platform (fails closed)
    const { page: nurse } = track(await signIn(browser, "nurse@wumihealth.dev"));
    await nurse.goto(`${BASE}/platform`);
    await expect(nurse.getByRole("heading", { name: "Organization approvals" })).toBeVisible();
    await expect(nurse.getByRole("status").first()).toContainText(
      /You do not have permission|insufficient_authority/i,
    );
    await expect(nurse.getByRole("button", { name: "Approve organization" })).toHaveCount(0);

    // 3. Super admin approves the organization on /platform
    const { page: superAdmin } = track(await signIn(browser, "superadmin@wumihealth.dev"));
    await superAdmin.goto(`${BASE}/platform`);
    await expect(superAdmin.getByRole("heading", { name: "Organization approvals" })).toBeVisible();

    const pendingCard = superAdmin
      .locator('section[aria-labelledby="pending-apps-heading"] li', { hasText: orgName })
      .first();
    await expect(pendingCard).toBeVisible({ timeout: 15_000 });
    await expect(pendingCard).toContainText(facilityName);
    await pendingCard.getByText(`Review application for ${orgName}`, { exact: true }).click();
    await pendingCard.getByRole("button", { name: "Approve organization" }).click();

    await expect(
      superAdmin.locator('[role="status"]', { hasText: "Organization approved." }),
    ).toBeVisible({ timeout: 15_000 });

    const reviewedRow = superAdmin
      .locator('section[aria-labelledby="reviewed-apps-heading"] tbody tr', { hasText: orgName })
      .first();
    await expect(reviewedRow).toBeVisible({ timeout: 15_000 });
    await expect(reviewedRow.getByText(/verified/i)).toBeVisible();

    // 4. Clinic admin selects the approved facility (if switcher shown) and creates a doctor invite on /staff
    await admin.goto(`${BASE}/staff`);
    await expect(admin.getByRole("heading", { name: "Staff & invites" })).toBeVisible();
    const facilitySelect = admin.locator("#active-facility");
    if (await facilitySelect.isVisible()) {
      const targetOption = facilitySelect.locator("option", { hasText: facilityName }).first();
      const targetFacilityId = await targetOption.getAttribute("value");
      expect(
        targetFacilityId,
        `Expected "${facilityName}" option in facility switcher`,
      ).toBeTruthy();
      await facilitySelect.selectOption(targetFacilityId!);
      await admin.getByRole("button", { name: "Switch facility" }).click();
      await admin.waitForURL((url) => url.pathname === "/", { timeout: 15_000 });
      await admin.goto(`${BASE}/staff`);
      await expect(admin.getByRole("heading", { name: "Staff & invites" })).toBeVisible();
    }

    const createInviteSection = admin.locator('section[aria-labelledby="create-invite-heading"]');
    await expect(createInviteSection).toBeVisible();
    await createInviteSection.getByLabel("Role").selectOption("doctor");
    await createInviteSection.getByRole("button", { name: "Create invite" }).click();

    const inviteStatus = admin.locator('[role="status"]', { hasText: "Staff invite created." });
    await expect(inviteStatus).toBeVisible({ timeout: 15_000 });
    const statusText = await inviteStatus.innerText();
    const codeMatch = statusText.match(/(WUMI-[A-Z0-9-]+)/i);
    expect(codeMatch, `Expected WUMI- invite code in status banner: ${statusText}`).not.toBeNull();
    const inviteCode = codeMatch![1].trim();

    const inviteRow = admin
      .locator('section[aria-labelledby="invites-table-heading"] tbody tr', {
        hasText: inviteCode,
      })
      .first();
    await expect(inviteRow).toBeVisible({ timeout: 15_000 });
    await expect(inviteRow).toContainText(/doctor/i);
  } finally {
    await Promise.all(contexts.map((c) => c.close().catch(() => undefined)));
    try {
      cleanupOrganizationByRegNo(legalRegNo);
    } catch {
      // Ignore cleanup errors if DB is unavailable during teardown
    }
  }
});
