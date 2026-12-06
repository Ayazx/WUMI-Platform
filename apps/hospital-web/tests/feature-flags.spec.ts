import { expect, test } from "@playwright/test";
import { seedQuery } from "./support/seed";
import { signInStaff } from "./support/staff";

// Wave 13 T8 WP-3 (G-027): the operator switch for public_directory (seeded by T4's migration 264).
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

test("super admin turns public_directory on and the public page lists care, then turns it off", async ({ page, browser }) => {
  const seeded = seedQuery("SELECT count(*) FROM authz.feature_flags WHERE key = 'public_directory';");
  test.skip(seeded !== "1", "public_directory is seeded by migration 264 (T4); not present in this database");
  const before = seedQuery("SELECT enabled FROM authz.feature_flags WHERE key = 'public_directory';");

  try {
    await signInStaff(page, "superadmin@wumihealth.dev");
    await page.goto("/platform/feature-flags");
    await expect(page.getByRole("heading", { name: "Feature switches" })).toBeVisible();

    const row = page.locator("tr", { hasText: "public_directory" });
    if (before === "t") {
      await row.getByLabel("Reason for public_directory").fill("Reset before the e2e check");
      await row.getByRole("button", { name: "Turn off" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
      await expect(page.locator('[role="status"]', { hasText: "public_directory is now off" })).toBeVisible();
    }

    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const publicPage = await visitor.newPage();
    await publicPage.goto("/find-care");
    await expect(publicPage.getByText(/Coming soon/i).first()).toBeVisible();

    await row.getByLabel("Reason for public_directory").fill("First listing moderated; e2e check");
    await row.getByRole("button", { name: "Turn on" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
    await expect(page.locator('[role="status"]', { hasText: "public_directory is now on" })).toBeVisible();
    await expect(row).toContainText("On");
    await expect(row).toContainText("First listing moderated; e2e check");

    await publicPage.reload();
    await expect(publicPage.getByText(/Coming soon/i)).toHaveCount(0);
    await visitor.close();
  } finally {
    seedQuery("UPDATE authz.feature_flags SET enabled = :'v'::boolean WHERE key = 'public_directory';", {
      v: before === "t" ? "true" : "false",
    });
  }
});

test("a clinic admin cannot reach the feature switches", async ({ page }) => {
  await signInStaff(page, "clinic.admin@wumihealth.dev");
  await page.goto("/platform/feature-flags");
  await expect(page.getByText("Feature switches are restricted")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Turn (on|off)$/ })).toHaveCount(0);
});
