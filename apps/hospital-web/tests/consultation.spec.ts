import { expect, test } from "@playwright/test";
import { seedQuery } from "./support/seed";

const patient = "e0000000-0000-0000-0000-0000000000d1";

test("structured consultation keeps explicit symptoms and examination scope through signing", async ({ page }, testInfo) => {
  const encounter = seedQuery(`
    INSERT INTO public.encounters (patient_id, organization_id, status, class_code, period_start, recorded_by)
    SELECT :'patient', '00000000-0000-0000-0000-0000000000c1', 'in-progress', 'AMB', now(), id
      FROM auth.users WHERE email = 'doctor@wumihealth.dev'
    RETURNING id;
  `, { patient });
  expect(encounter).toMatch(/^[a-f0-9-]{36}$/i);

  try {
    await page.goto(`/patients/${patient}?visit=${encounter}`);
    await expect(page.getByText("Chart context for this consultation")).toBeVisible();
    await page.getByLabel("Reason for visit").fill("Synthetic respiratory review");
    await page.locator("summary").filter({ hasText: /^Patient and history$/ }).click();
    const denied = page.getByRole("combobox", { name: "Symptoms explicitly denied" });
    await denied.fill("chest pai");
    await denied.press("ArrowDown");
    await denied.press("Enter");
    await expect(denied).toHaveValue("chest pain");
    await page.getByRole("button", { name: "Undo completion" }).click();
    await expect(denied).toHaveValue("chest pai");
    await denied.fill("chest pain");

    await page.locator("summary").filter({ hasText: /^Examination$/ }).click();
    await page.getByLabel("Examination scope", { exact: true }).selectOption("not-examined");
    await page.getByPlaceholder("Assessment", { exact: true }).fill("Etiology remains uncertain.");
    await page.getByRole("button", { name: "Save visit note" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Encounter saved/i })).toBeVisible();
    await page.getByRole("button", { name: "Sign and close visit" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Visit signed|Encounter signed/i })).toBeVisible();

    await page.goto(`/visits/${encounter}`);
    await expect(page.getByRole("heading", { name: "Signed visit" })).toBeVisible();
    await expect(page.getByText(/Symptoms explicitly denied: chest pain/)).toBeVisible();
    await expect(page.getByText(/Examination scope: Not examined/)).toBeVisible();
    await expect(page.getByText(/Assessment: Etiology remains uncertain/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("signed-synthetic-consultation.png"), animations: "disabled" });
  } finally {
    seedQuery("DELETE FROM public.encounters WHERE id = :'encounter';", { encounter });
  }
});
