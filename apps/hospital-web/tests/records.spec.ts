import { expect, test } from "@playwright/test";

/**
 * Three read paths the backend program added, each asserted where only a browser can:
 * the session list (P-01), the author reading their own signed visit (G-84), and the record export
 * refusing a patient the caller cannot read (P-01, …154).
 *
 * The unreadable patient is seeded and belongs to another facility — measured, not assumed:
 * `authz.has_patient_access` answers false for the doctor on c9000000-…-0001.
 */
const UNREADABLE_PATIENT = "c9000000-0000-0000-0000-000000000001";
// Seeded finished encounter recorded_by the doctor — the G-84 author-read branch.
const AUTHORED_VISIT = "ec000000-0000-0000-0000-0000000000f6";

test("the session list names this device and states the token window", async ({ page }) => {
  await page.goto("/sessions");
  await expect(page.getByRole("heading", { name: "Signed-in devices" })).toBeVisible();
  // The sentence that stops "signed out" from reading as "that laptop is locked out now".
  await expect(page.getByText(/Access tokens already issued keep working until they expire/i)).toBeVisible();
  await expect(page.getByText(/This device/i).first()).toBeVisible();
});

test("the clinician who signed a visit can read it again", async ({ page }) => {
  await page.goto(`/visits/${AUTHORED_VISIT}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The refusal copy must not be what a visit's own author sees.
  await expect(page.getByText(/This visit is not open to you/i)).toHaveCount(0);
});

test("exporting a patient the caller cannot read is refused, not silently empty", async ({ page }) => {
  const response = await page.request.get(`/api/patients/${UNREADABLE_PATIENT}/export`);
  expect(response.status()).toBe(403);
  // A refusal body must not be a record with empty sections — that reads as "this patient has nothing".
  const body = await response.text();
  expect(body).not.toContain('"observations"');
});
