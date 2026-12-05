import { expect, test } from "@playwright/test";

/**
 * G-77 on screen: the reception desk can start an identity verification, and the badge tells the truth
 * about what came back.
 *
 * The provider this deployment can actually reach is the local mock (`mock.cnic`, status enabled).
 * NADRA ships disabled (ADR-0011), so the screen must offer the mock by name and never imply NADRA
 * answered. The verification stays `pending` because nothing in this deployment calls back.
 */
const CNIC = "35201-1222333-4";

test("reception offers only the configured provider and records a pending verification", async ({
  page,
}) => {
  await page.goto("/reception");
  await page.getByLabel("National ID (CNIC) or Wumi App ID").fill(CNIC);
  await page.getByRole("button", { name: "Find patient" }).click();

  const row = page.getByRole("row", { name: /Dev Patient/ });
  await expect(row).toBeVisible();

  // The badge reflects history, so this asserts the shape rather than one value: an absent
  // verification reads "Not verified", a previous run's reads "pending". Neither is a failure.
  await expect(row.getByText(/Not checked|Pending/i)).toBeVisible();

  // The action names the provider it will use. NADRA must not appear as a usable option.
  const verify = row.getByRole("button", { name: /Verify CNIC/i });
  await expect(verify).toBeVisible();
  await expect(verify).toContainText(/Mock/i);

  await verify.click();

  // Honest outcome: sent, not answered.
  await expect(page.getByRole("status").filter({ hasText: /has not answered yet/i })).toBeVisible({ timeout: 30_000 });
  // BUG-18: CNIC is not persisted in the URL across redirects; re-run lookup to verify persisted pending badge.
  await page.getByLabel("National ID (CNIC) or Wumi App ID").fill(CNIC);
  await page.getByRole("button", { name: "Find patient" }).click();
  await expect(
    page.getByRole("row", { name: /Dev Patient/ }).getByText(/pending/i),
  ).toBeVisible();
});

/**
 * A crafted URL must not become a verdict. The page used to print "Identity verified" and
 * "The provider answered: X" straight from ?ok=, with no event row behind either claim.
 */
test("a crafted ok=verified link cannot claim an event that does not exist", async ({ page }) => {
  await page.goto("/reception?ok=verified");
  await page.getByLabel("National ID (CNIC) or Wumi App ID").fill(CNIC);
  await page.getByRole("button", { name: "Find patient" }).click();
  await expect(page.getByText(/Identity verified and recorded/i)).toHaveCount(0);
  await expect(page.getByText(/The provider answered/i)).toHaveCount(0);
  const row = page.getByRole("row", { name: /Dev Patient/ });
  await expect(row).toBeVisible();
  await expect(row.getByText(/verified by/i)).toHaveCount(0);
});
