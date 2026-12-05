import { expect, test } from "@playwright/test";

/**
 * P-08 — receptionist web registration page and server action are present.
 * Build/unit coverage carries the deep business assertions (test:unit).
 */
test("reception register page renders the server-action registration form", async ({ page }) => {
  await page.goto("/reception/register");
  await expect(page.getByRole("heading", { name: "Register patient" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Register patient/ })).toBeVisible();
});

test("valid registration reaches Patient registered through api_register_patient", async ({ page }) => {
  const ts = Date.now();
  const cnic = ("9990000000000" + String(ts % 1000000000)).slice(-13);
  await page.goto("/reception/register");
  await page.getByLabel(/Given name/).fill(`P08${ts}`);
  await page.getByLabel(/Family name/).fill(`Spec${ts}`);
  await page.getByLabel(/CNIC/).fill(cnic);
  await page.getByLabel(/Date of birth/).fill("1990-01-01");
  await page.getByLabel(/Gender/).selectOption("female");
  await page.getByLabel(/Phone/).fill("03001112222");
  await page.getByRole("button", { name: /Register patient/ }).click();
  const handoff = page.getByRole("status").filter({ hasText: /Patient registered/i });
  await expect(handoff).toBeVisible();
  await expect(handoff.getByRole("button", { name: "Print claim slip" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(handoff.getByRole("heading", { name: "Clinic record claim slip" })).toBeVisible();
  await expect(handoff.getByText(/One-time claim code/i)).toBeVisible();
  await expect(page.getByText(cnic, { exact: true })).toHaveCount(0);
});

test("invalid registration is refused on /reception/register", async ({ page }) => {
  await page.goto("/reception/register");
  await page.getByRole("button", { name: /Register patient/ }).click();
  await expect(page.getByRole("alert").first()).toContainText(/required|invalid|missing/i);
});
