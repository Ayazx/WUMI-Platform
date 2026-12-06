import { expect, test } from "@playwright/test";
import { signInPatient } from "./support/staff";

/**
 * Wave 13 integration smoke: the cross-track joins that no single track could check alone.
 * Runs on the seeded local stack. Flags stay as seeded (all off).
 */
test.use({ storageState: { cookies: [], origins: [] } });

test("signed-out pages from T3, T4 and T6 open without sign-in, inside the public shell", async ({ page }) => {
  for (const path of ["/join", "/find-care", "/find-care/labs"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(400);
    await expect(page, path).not.toHaveURL(/\/login/);
  }
  // T6's lab search now sits in T4's PublicShell: skip link, Find care nav, emergency footer.
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeAttached();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Find care" })).toBeVisible();
  await expect(page.getByText("In an emergency, do not book online.")).toBeVisible();
});

test("patient nav reaches every wave-13 patient page, and the old symptom check redirects", async ({ page }) => {
  test.setTimeout(90_000);
  await signInPatient(page);
  const nav = page.getByRole("navigation", { name: "Patient portal navigation" });
  for (const [label, path] of [
    ["Health history", "/patient/health-history"],
    ["Find care", "/patient/find-care"],
    ["Lab tests", "/patient/lab-tests"],
  ] as const) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", path);
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
  }
  // Urdu is held for now (founder, 2026-12-06): no language switch, and ?lang=ur still renders English.
  await page.goto("/patient/find-care?lang=ur");
  await expect(page.getByRole("link", { name: "اردو" })).toHaveCount(0);
  await expect(page.locator("[lang=ur]")).toHaveCount(0);
  await page.goto("/patient/symptom-check");
  await expect(page).toHaveURL(/\/patient\/find-care/);
});
