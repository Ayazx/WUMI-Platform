import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { seedQuery } from "./support/seed";
import { seedPassword, signInStaff } from "./support/staff";

/**
 * Wave 13 Track 3 gate: a solo orthodontist joins from /join/dentist, sends PMDC details,
 * a super-admin approves with register evidence, and the setup wizard ends in pending_review.
 * Needs the seeded local stack (email confirmation on, as in supabase/config.toml) and Track 4's
 * middleware change that makes /join public.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% wumi test\n%%EOF\n") });
const png = (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"),
});

async function upload(page: Page, label: string | RegExp, file: ReturnType<typeof pdf>) {
  const input = page.getByLabel(label);
  await input.setInputFiles(file);
  await expect(input.locator("xpath=following-sibling::p[1]")).toContainText("Uploaded", { timeout: 15_000 });
}

test("solo orthodontist: join, verify with evidence, set up, send for publication", async ({ page, browser, baseURL }) => {
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  test.setTimeout(180_000);
  const email = `ortho.${randomUUID().slice(0, 8)}@wumihealth.dev`;
  const registration = `${Math.floor(10000 + Math.random() * 89999)}-D`;

  // 1. Join as a dentist.
  await page.goto("/join/dentist");
  await expect(page.getByRole("heading", { name: "Join as a dentist" })).toBeVisible();
  await page.getByLabel("Full name, as on your PMDC certificate").fill("Ayesha Orthodontist");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create my dentist account" }).click();
  // wave13:integration — the local stack keeps email confirmation on (supabase/config.toml), so confirm
  // the address the way the emailed link would, then sign in from /login, which returns applicants to setup.
  await expect(page.getByText(/Your account is created\./)).toBeVisible({ timeout: 30_000 });
  seedQuery("UPDATE auth.users SET email_confirmed_at = now() WHERE email = :'email';", { email });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/practice/setup**", { timeout: 30_000 });
  // The patient home points the applicant back to their practice instead of the patient welcome flow.
  await page.goto("/patient");
  await expect(page).toHaveURL(/\/patient$/);
  await page.getByRole("link", { name: "Open Your practice" }).click();
  await page.waitForURL("**/practice/setup**");

  // 2. Send PMDC details with one dental specialty and its evidence.
  await page.getByLabel("PMDC registration number").fill(registration);
  await page.getByLabel("Your name, exactly as on the register").fill("Ayesha Orthodontist");
  await page.getByLabel("CNIC number").fill(`35202-${Math.floor(1000000 + Math.random() * 8999999)}-1`);
  await page.getByLabel("Specialty 1").selectOption("orthodontics");
  await page.getByLabel("Qualification (for example FCPS, MS, MDS)").fill("FCPS Orthodontics");
  await page.getByLabel("Awarding body or institution").fill("CPSP");
  await page.getByLabel("Year awarded").fill("2016");
  await upload(page, /Qualification certificate/, pdf("fcps.pdf"));
  await upload(page, /PMDC registration certificate/, pdf("pmdc.pdf"));
  await upload(page, /BDS degree/, pdf("bds.pdf"));
  await page.getByRole("button", { name: "Send for verification" }).click();
  await page.waitForURL("**/practice/setup/status**");
  await expect(page.getByRole("heading", { name: "Application received" })).toBeVisible();

  // 3. A super-admin starts the review and approves with register evidence.
  const adminContext = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    const admin = await adminContext.newPage();
    await signInStaff(admin, "superadmin@wumihealth.dev");
    await admin.goto("/platform/practitioner-verifications");
    // Pick this run's application by its PMDC number: earlier runs leave applicants with the same name.
    await admin.getByRole("row").filter({ hasText: registration }).getByRole("link", { name: "Ayesha Orthodontist" }).click();
    await admin.getByRole("button", { name: "Start review" }).click();
    await expect(admin.getByText("Review started.")).toBeVisible();
    await admin.getByLabel("Register page you checked (pmdc.pk)").fill("https://www.pmdc.pk/");
    await admin.getByLabel("Registration status shown").fill("Valid");
    await admin.getByLabel("Valid until (as shown on the register)").fill(`${new Date().getFullYear() + 2}-12-31`);
    await upload(admin, /Screenshot of the register entry/, png("register.png"));
    await admin.getByRole("radio", { name: "Verified" }).check();
    await admin.getByLabel(/Qualification seen for/).fill("FCPS Orthodontics");
    await admin.getByLabel("The name and father's name on the register match the application.").check();
    await admin.getByLabel("I checked this registration on the PMDC register myself, just now.").check();
    await admin.getByRole("button", { name: "Approve and set up the practice" }).click();
    await expect(admin.getByText("Approved. The practice, membership and specialties are set up.")).toBeVisible();
  } finally {
    await adminContext.close();
  }

  // 4. Setup wizard.
  await page.goto("/practice/setup");
  await expect(page.getByRole("heading", { name: "You are verified" })).toBeVisible();
  await page.goto("/practice/setup/practice");
  await page.getByLabel("Practice name, as patients will see it").fill("Smile Line Orthodontics");
  await page.getByLabel("Street address").fill("12 Main Boulevard");
  await page.getByLabel("City").fill("Lahore");
  await page.getByLabel("Province or territory").selectOption("Punjab");
  await page.getByRole("button", { name: "Save practice" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/practice/setup/hours");
  await page.getByLabel("Open on Monday").check();
  await page.getByRole("button", { name: "Save hours" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/practice/setup/fee_and_modes");
  await page.getByLabel("In person at my practice").check();
  await page.getByLabel("Consultation fee (PKR)").fill("2500");
  await page.getByRole("button", { name: "Save fee and modes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/practice/setup/services");
  await page.getByLabel(/Services you offer/).fill("Braces and aligners\nRetainers");
  await page.getByRole("button", { name: "Save services" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/practice/setup/profile");
  await page.getByLabel("Languages you consult in (comma separated)").fill("Urdu, English");
  await page.getByLabel("About you (up to 1,200 characters)").fill("Orthodontist treating children and adults with braces and clear aligners.");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/practice/setup/preview");
  await expect(page.getByText("PMDC verified · Solo practice")).toBeVisible();
  await page.goto("/practice/setup/publish");
  await page.getByRole("button", { name: "Send my profile for publication" }).click();
  await expect(page.getByText("Profile status:")).toContainText("pending review");
});
