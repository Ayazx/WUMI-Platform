import { test as setup } from "@playwright/test";
import { signInStaff } from "./support/staff";

setup("authenticate as staff", async ({ page }) => {
  await signInStaff(page, process.env.WUMI_TEST_EMAIL ?? "doctor@wumihealth.dev");
  await page.context().storageState({ path: "tests/.auth/state.json" });
});
