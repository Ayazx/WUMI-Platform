import { execFileSync } from "node:child_process";
import { expect, test as setup } from "@playwright/test";

const EMAIL = process.env.WUMI_TEST_EMAIL ?? "doctor@wumihealth.dev";
const PASSWORD = process.env.WUMI_TEST_PASSWORD ?? "Wumi@DevTest2026";
const stateFile = "tests/.auth/state.json";

const totp = () =>
  execFileSync("node", ["scripts/dev-totp.mjs", EMAIL], { encoding: "utf8" });

/** Staff sign-in is password + TOTP; the suite reuses the resulting cookies. */
setup("authenticate as staff", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Staff email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL("**/login/mfa**");
  await page.getByPlaceholder("000000").fill(totp());
  await page.getByRole("button", { name: "Verify" }).click();

  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await page.context().storageState({ path: stateFile });
});
