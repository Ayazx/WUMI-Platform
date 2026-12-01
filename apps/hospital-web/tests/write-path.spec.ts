import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";

/**
 * The write path, end to end, as three humans would do it.
 *
 * This exists because two screens shipped dead: Sign-and-release posted a note
 * where the RPC wanted a step-up password, and Dispense read a table RLS refuses
 * to a pharmacist. Lint, build, 1255 database assertions and an axe gate all
 * passed over both. Only a click found them.
 *
 * Each test signs in for real (password + TOTP) and drives its own fixtures, so it
 * never depends on a row another test consumed. It does depend on the SEEDED open
 * encounter: access to a chart comes from an open treatment relationship, so with
 * every visit signed the patient record is deliberately unreadable. The demo
 * walkthrough signs that encounter, so run this suite before the demo or reset.
 */

const BASE = "http://127.0.0.1:3100";
const PATIENT = "e0000000-0000-0000-0000-0000000000d1";
const PASSWORD = "Wumi@DevTest2026";

async function signIn(browser: Browser, email: string) {
  // A context created by hand still inherits the project's storageState, so it
  // would arrive already signed in as doctor and /login would bounce to /. Start empty.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return page;
}

/**
 * Opens the seeded patient, failing fast if the open encounter is gone. Without this
 * the suite times out for two minutes on a control that will never appear, which
 * reads like a broken screen instead of a used-up database.
 */
async function openChart(page: Awaited<ReturnType<typeof signIn>>) {
  await page.goto(`${BASE}/patients/${PATIENT}`);
  await expect(
    page.getByRole("button", { name: "Save encounter" }),
    "No open encounter for the seeded patient — the database has been used for a demo. Run `npx supabase db reset`.",
  ).toBeVisible({ timeout: 15_000 });
}

test.setTimeout(120_000);

test("a clinician orders, the lab results and releases, the result is final", async ({ browser }) => {
  // A unique test name, so this run finds its OWN row in a shared inbox.
  const label = `CBC panel E2E-${Date.now()}`;

  const doctor = await signIn(browser, "doctor@wumihealth.dev");
  await openChart(doctor);
  await doctor.getByLabel("Diagnosis code").selectOption("58410-2");
  await doctor.getByPlaceholder("Test name").fill(label);
  await doctor.getByPlaceholder("Clinical reason").fill("E2E — fatigue, ?anaemia");
  await doctor.getByRole("button", { name: "Send to lab" }).click();
  await expect(doctor.getByRole("status")).toContainText(/order/i);

  const lab = await signIn(browser, "lab.tech@wumihealth.dev");
  await lab.goto(`${BASE}/lab`);
  const row = lab.locator("tr", { hasText: label });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Accept" }).click();
  await expect(lab.getByRole("status")).toContainText(/claimed/i);

  // The claim turns the row's Accept into the only route into result entry.
  await lab.locator("tr", { hasText: label }).getByRole("link", { name: "Enter results" }).click();
  await expect(lab.getByRole("heading", { name: "CBC panel", exact: false })).toBeVisible();

  for (const [code, value] of [["718-7", "13.2"], ["4544-3", "40.1"], ["777-3", "250"], ["6690-2", "7.4"]]) {
    await lab.getByLabel(`Value for ${code}`).fill(value);
  }
  await lab.getByRole("button", { name: "Save results" }).click();
  await expect(lab.getByRole("status")).toContainText("Saved 4 result");
  // G-10: a saved result is still provisional until a clinician signs it.
  await expect(lab.getByText(/Provisional — saved, not yet released/i)).toBeVisible();

  // Signing is a step-up: the RPC refuses without a freshly verified password.
  await lab.getByLabel("Password to sign the report").fill(PASSWORD);
  await lab.getByRole("button", { name: "Sign and release" }).click();
  await expect(lab.getByRole("status")).toContainText("Report released.");
  await expect(lab.getByText(/Provisional — saved, not yet released/i)).not.toBeVisible();

  // The release is visible where it matters: the ordering clinician's RECENT RESULTS. This is the
  // G-80 rule — the provider who placed the order reads its result without a separate labs grant.
  await openChart(doctor);
  const results = doctor.locator("section", { hasText: "Recent results" });
  await expect(results.getByText(label)).toBeVisible();
});

test("a pharmacist claims a prescription and dispenses it", async ({ browser }) => {
  // Write our own script first, so this test never depends on how many seeded ones are left:
  // it adds one unclaimed and dispenses one, which keeps the pool the size it found it.
  const doctor = await signIn(browser, "doctor@wumihealth.dev");
  await openChart(doctor);
  await doctor.getByLabel("Medication").selectOption({ index: 0 });
  await doctor.getByRole("button", { name: "Prescribe" }).click();
  await expect(doctor.getByRole("status")).toContainText(/prescription/i);

  const pharmacy = await signIn(browser, "pharmacist@wumihealth.dev");
  await pharmacy.goto(`${BASE}/pharmacy`);
  await expect(pharmacy.getByRole("heading", { name: "Pharmacy inbox" })).toBeVisible();

  const unclaimed = pharmacy.locator("tr", { has: pharmacy.getByRole("button", { name: "Accept" }) });
  await expect(unclaimed.first(), "the seeded inbox has no unclaimed prescription left to dispense").toBeVisible();
  const before = await unclaimed.count();
  expect(before, "the seeded inbox has no unclaimed prescription left to dispense").toBeGreaterThan(0);

  const first = unclaimed.first();
  await first.getByRole("button", { name: "Accept" }).click();
  await expect(pharmacy.getByRole("status")).toContainText(/claimed/i);

  // The claimed row is the only one that shows a drug name and a Dispense control.
  const claimed = pharmacy
    .locator("tr", { has: pharmacy.getByPlaceholder("password") })
    .first();
  await expect(claimed).toBeVisible();

  // A gating interaction must be acknowledged per finding, or the server refuses the dispense.
  // The selects sit in a sibling row and are bound to this row's form by the `form` attribute.
  const formId = await claimed.locator("form").getAttribute("id");
  const acks = pharmacy.locator(`select[form="${formId}"]`);
  for (let i = 0; i < (await acks.count()); i++) {
    await acks.nth(i).selectOption({ index: 1 });
  }

  await claimed.getByPlaceholder("password").fill(PASSWORD);
  await claimed.getByRole("button", { name: "Dispense" }).click();
  await expect(pharmacy.getByRole("status")).toContainText(/dispensed/i);

  // A completed script leaves the inbox: one fewer row than before the claim.
  await expect(unclaimed).toHaveCount(before - 1);
});

test("a colleague's stale save is refused, not silently applied", async ({ browser }) => {
  // Two sessions on the same draft, both loaded before either writes. This is the real shape of the
  // bug G-65 describes: not a double-click, two people.
  const first = await signIn(browser, "doctor@wumihealth.dev");
  const second = await signIn(browser, "doctor@wumihealth.dev");

  await openChart(first);
  await openChart(second);

  await first.getByPlaceholder("Reason for visit").fill("First clinician's note");
  await first.getByRole("button", { name: "Save encounter" }).click();
  await expect(first.getByRole("status")).toContainText(/saved/i);

  // The second page still holds the version it read before that save.
  await second.getByPlaceholder("Reason for visit").fill("Second clinician's note");
  await second.getByRole("button", { name: "Save encounter" }).click();
  await expect(second.getByRole("status")).toContainText(/colleague saved/i);
});
