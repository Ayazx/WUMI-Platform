#!/usr/bin/env node
/**
 * The demo, as a script: one patient, six desks, eight screenshots.
 *
 *   node scripts/demo-walkthrough.mjs [outDir]
 *
 * It drives the product the way three humans would — reception, clinician, lab,
 * pharmacist, cashier — and asserts every step against the screen. A screenshot
 * is only written after its step passed, so a broken demo fails instead of
 * quietly producing a pretty picture of the wrong thing.
 *
 * Run `wumi-health/scripts/demo-reset.sh` first: this writes real rows.
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const BASE = process.env.WUMI_BASE ?? "http://127.0.0.1:3100";
const OUT = process.argv[2] ?? "/tmp/wumi-demo";
const PASSWORD = "Wumi@DevTest2026";
const PATIENT = "e0000000-0000-0000-0000-0000000000d1";
const CNIC = "3520112223334";
// Unique to the second, so a second run cannot match the first run's row in a shared inbox.
const label = `CBC panel ${new Date().toISOString().slice(11, 19)}`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
let step = 0;

const shot = async (page, name) => {
  step += 1;
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/${String(step).padStart(2, "0")}-${name}.png`, fullPage: true });
  console.log(`  ${String(step).padStart(2, "0")} ${name}`);
};

async function signIn(email) {
  // Empty storage state on purpose: a hand-made context otherwise inherits the
  // project's saved session and /login bounces straight to /.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1000 },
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
  await page.getByRole("button", { name: "Verify code" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return page;
}

const must = (condition, message) => {
  if (!condition) throw new Error(message);
};

console.log(`demo → ${BASE}, screenshots in ${OUT}`);

// ── the front desk finds the record ─────────────────────────────────────────────
const nurse = await signIn("nurse@wumihealth.dev");
await shot(nurse, "overview");
await nurse.goto(`${BASE}/reception`);
await nurse.getByLabel("National ID (CNIC) or Wumi App ID").fill(CNIC);
await nurse.getByRole("button", { name: "Find patient" }).click();
await nurse.getByText("WMH-", { exact: false }).first().waitFor();
await shot(nurse, "reception-found");

// ── the clinician orders and prescribes ────────────────────────────────────────
const doctor = await signIn("doctor@wumihealth.dev");
await doctor.goto(`${BASE}/patients/${PATIENT}`);
await shot(doctor, "patient-record");

await doctor.getByLabel("Diagnosis code").selectOption("58410-2");
await doctor.getByPlaceholder("Test name").fill(label);
await doctor.getByPlaceholder("Clinical reason").fill("Fatigue and pallor, ?anaemia");
await doctor.getByRole("button", { name: "Send to lab" }).click();
await doctor.getByRole("status").filter({ hasText: /order/i }).waitFor();

await doctor.getByLabel("Medication").selectOption({ index: 0 });
await doctor.getByRole("button", { name: "Prescribe" }).click();
await doctor.getByRole("status").filter({ hasText: /prescription/i }).waitFor();
await shot(doctor, "clinician-ordered");

// ── the lab results it and signs ───────────────────────────────────────────────
const lab = await signIn("lab.tech@wumihealth.dev");
await lab.goto(`${BASE}/lab`);
const order = lab.locator("tr", { hasText: label });
await order.getByRole("button", { name: "Accept" }).click();
await lab.getByRole("status").filter({ hasText: /claimed/i }).waitFor();
await shot(lab, "lab-inbox");

await lab.locator("tr", { hasText: label }).getByRole("link", { name: "Enter results" }).click();
for (const [code, value] of [["718-7", "9.1"], ["4544-3", "31.4"], ["777-3", "180"], ["6690-2", "6.2"]]) {
  await lab.getByLabel(`Value for ${code}`).fill(value);
}
await lab.getByRole("button", { name: "Save results" }).click();
await lab.getByRole("status").filter({ hasText: /Saved/i }).waitFor();
// The grid now shows each analyte's reference range and the flag the DATABASE computed on write.
await shot(lab, "lab-result-entry");

await lab.getByLabel("Password to sign the report").fill(PASSWORD);
await lab.getByRole("button", { name: "Sign and release" }).click();
await lab.getByRole("status").filter({ hasText: /released/i }).waitFor();
await shot(lab, "lab-released");

// ── the clinician reads their own result (G-80) ────────────────────────────────
await doctor.goto(`${BASE}/patients/${PATIENT}`);
const results = doctor.locator("section", { hasText: "Recent results" });
must(await results.getByText(label).isVisible(), "the released result is not in Recent results");
await shot(doctor, "clinician-result-visible");


// ── the pharmacy acknowledges the interaction and dispenses ────────────────────
const pharmacy = await signIn("pharmacist@wumihealth.dev");
await pharmacy.goto(`${BASE}/pharmacy`);
await shot(pharmacy, "pharmacy-inbox");

const unclaimed = pharmacy.locator("tr", { has: pharmacy.getByRole("button", { name: "Accept" }) });
must((await unclaimed.count()) > 0, "no unclaimed prescription in the seeded inbox");
await unclaimed.first().getByRole("button", { name: "Accept" }).click();
await pharmacy.getByRole("status").filter({ hasText: /claimed/i }).waitFor();

const claimed = pharmacy.locator("tr", { has: pharmacy.getByPlaceholder("password") }).first();
const formId = await claimed.locator("form").getAttribute("id");
const acks = pharmacy.locator(`select[form="${formId}"]`);
for (let i = 0; i < (await acks.count()); i++) await acks.nth(i).selectOption({ index: 1 });
await shot(pharmacy, "pharmacy-safety-ack");

await claimed.getByPlaceholder("password").fill(PASSWORD);
await claimed.getByRole("button", { name: "Dispense" }).click();
await pharmacy.getByRole("status").filter({ hasText: /dispensed/i }).waitFor();
await shot(pharmacy, "pharmacy-dispensed");

// ── the money ─────────────────────────────────────────────────────────────────
const cashier = await signIn("clinic.admin@wumihealth.dev");
await cashier.goto(`${BASE}/queue`);
const arrived = cashier.locator("tr", { has: cashier.getByRole("button", { name: "Open billing" }) }).first();
must((await arrived.count()) > 0, "no arrived appointment to bill");
await arrived.getByRole("button", { name: "Open billing" }).click();
// The bill action lands on the invoice it just created, so the demo follows the URL rather than
// guessing which invoice is newest.
await cashier.waitForURL(/\/billing\/[0-9a-f-]{36}$/, { timeout: 20_000 });
await shot(cashier, "invoice-draft");

// A bill starts as an EMPTY draft. Three real steps follow, and the server refuses to skip any of
// them: add a line, issue (which freezes the lines), then take money.
await cashier.getByLabel("Service").selectOption({ index: 1 });
await cashier.getByRole("button", { name: "Add line" }).click();
await cashier.getByRole("status").filter({ hasText: /line added/i }).waitFor({ timeout: 20_000 });

await cashier.getByRole("button", { name: "Issue invoice" }).click();
await cashier.getByRole("status").filter({ hasText: /issued/i }).waitFor({ timeout: 20_000 });

// The payment field arrives prefilled with the outstanding balance, so the demo does not type a
// number: whatever the invoice says is what gets paid.
await cashier.getByRole("button", { name: "Record payment" }).click();
await cashier.getByRole("status").filter({ hasText: /payment recorded/i }).waitFor({ timeout: 20_000 });
await shot(cashier, "invoice-paid");

await cashier.getByRole("link", { name: /receipt/i }).click();
await cashier.waitForURL(/\/receipt$/, { timeout: 20_000 });
await shot(cashier, "receipt");


// Last: the clinician closes the visit. Signing ends the treatment relationship, so the record stops
// being open to them — the page says so instead of showing an empty chart (G-84).
await doctor.goto(`${BASE}/patients/${PATIENT}`);
await doctor.getByRole("button", { name: "Sign and close encounter" }).click();
await doctor.getByRole("status").filter({ hasText: /signed/i }).waitFor();
await shot(doctor, "clinician-signed");

await browser.close();
console.log(`\n${step} screenshots. Every step asserted against the screen.`);
