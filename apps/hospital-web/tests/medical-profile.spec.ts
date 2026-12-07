import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { scanAA } from "./support/release";
import { seedPassword, signInPatient } from "./support/staff";

/**
 * The patient sees what they entered in the health-history intake: in full under
 * Profile → Medical profile, and summarised on the health overview, Health Card and Medicines.
 * Answers are saved through the same RPC the wizard uses, as the seeded patient.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const EMAIL = "patient@wumihealth.dev";

async function saveAnswers() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { error: authError } = await db.auth.signInWithPassword({ email: EMAIL, password: seedPassword });
  expect(authError).toBeNull();
  const { data: intake, error } = await db.rpc("api_get_my_intake", { p_patient_id: null });
  expect(error).toBeNull();
  const version = (key: string) => intake.sections.find((s: { key: string }) => s.key === key).version as number;
  const payloads: Record<string, unknown> = {
    allergies: { answers: { status: "has_items" }, items: [{ display: "Penicillin", category: "medication", reaction: "rash" }], complete: true },
    medications: { answers: { status: "has_items" }, items: [{ display: "Metformin", strength: "500 mg", frequency: "twice_daily" }], complete: true },
    conditions: { answers: { status: "has_items" }, items: [{ condition_key: "diabetes", display: "Type 2 diabetes", controlled: "yes" }], complete: true },
    family_history: { answers: { status: "has_items" }, items: [{ relationship: "mother", condition_key: "hypertension", display: "High blood pressure" }], complete: true },
  };
  for (const [section, payload] of Object.entries(payloads)) {
    const res = await db.rpc("api_save_intake_section", {
      p_patient_id: null, p_section: section, p_payload: payload, p_base_version: version(section), p_request_id: crypto.randomUUID(),
    });
    expect(res.error, section).toBeNull();
  }
}

test("onboarding answers show in Medical profile, overview, Health Card and Medicines", async ({ page }) => {
  test.setTimeout(120_000);
  await saveAnswers();
  await signInPatient(page, EMAIL);
  const shots = process.env.WUMI_SHOTS_DIR;

  await page.goto("/patient/profile?section=medical");
  const profile = page.getByRole("region", { name: "Medical profile" });
  await expect(profile.getByText("Penicillin")).toBeVisible();
  await expect(profile.getByText("What happened: Rash")).toBeVisible();
  await expect(profile.getByText("Metformin")).toBeVisible();
  await expect(profile.getByText("Strength: 500 mg · How often: Twice a day")).toBeVisible();
  await expect(profile.getByText("Mother · High blood pressure")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/medical-profile.png`, fullPage: true });
  await scanAA(page);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (shots) await profile.screenshot({ path: `${shots}/medical-profile-mobile.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await profile.getByRole("link", { name: "Edit Allergies" }).click();
  await expect(page).toHaveURL(/\/patient\/health-history\/allergies$/);

  await page.goto("/patient");
  const summary = page.getByRole("region", { name: "Your medical profile" });
  await expect(summary.getByText("Penicillin")).toBeVisible();
  await expect(summary.getByText("Type 2 diabetes")).toBeVisible();
  await expect(summary.getByRole("link", { name: "View and edit" })).toHaveAttribute("href", "/patient/profile?section=medical");
  if (shots) await summary.screenshot({ path: `${shots}/overview-summary.png` });
  await scanAA(page);

  await page.goto("/patient/card");
  const card = page.getByRole("region", { name: "Medical profile" });
  await expect(card.getByText("Metformin")).toBeVisible();
  await expect(page.getByText("Penicillin, Penicillin")).toHaveCount(0);
  await scanAA(page);
  if (shots) await page.screenshot({ path: `${shots}/health-card.png`, fullPage: true });

  await page.goto("/patient/medications");
  await expect(page.getByRole("region", { name: "Medicines you told us about" }).getByText("Metformin")).toBeVisible();
});
