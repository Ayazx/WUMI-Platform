import { expect } from "@playwright/test";
import { authThemes, scanAA, test } from "./support/release";

const routes = [
  ["/login", "Sign in to Wumi Health"],
  ["/login/mfa", "Verify your sign-in"],
  ["/login/forgot-password", "Forgot password"],
  ["/login/reset-password", "Set new password"],
  ["/register", "Create a patient account"],
  ["/unavailable", "Connection unavailable"],
] as const;

test.use({ role: "public" });

for (const width of [390, 1440]) {
  for (const theme of authThemes) {
    test(`public pages fit ${width}px and pass automated AA checks in ${theme}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      for (const [route, heading] of routes) {
        await test.step(route, async () => {
          const response = await page.goto(route + "?theme=" + theme);
          expect(response?.status()).toBe(200);
          await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
          expect(pageWidth).toBeLessThanOrEqual(width);
          await scanAA(page);
        });
      }
    });
  }
}
