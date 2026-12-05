import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import { test } from "./support/release";
import { seedPassword } from "./support/staff";

test.use({ role: "public" });

test("auth portal honors ?theme query param, clean wumihealth.com links, password toggle, and recovery/register flows", async ({
  page,
}) => {
  await page.goto("/login?theme=light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".wumi-auth")).toHaveCSS("background-color", "rgb(242, 250, 252)");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toHaveCSS("background-color", "rgb(199, 255, 46)");
  await expect(page.getByRole("link", { name: "Wumi Health home" }).locator("img")).toHaveCSS("width", "72px");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to account form" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#account-form")).toBeFocused();


  // Workstation 4-theme switcher must never appear on auth routes
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);

  // Switch to dark via ?theme=dark
  await page.goto("/login?theme=dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);

  // Clean wumihealth.com back-link and zero .vercel.app hrefs
  const siteLink = page
    .locator('a[href="https://wumihealth.com"]')
    .filter({ hasText: "wumihealth.com" })
    .first();
  await expect(siteLink).toBeVisible();
  await expect(siteLink).toHaveAttribute("href", "https://wumihealth.com");

  const vercelHrefs = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => href.includes(".vercel.app")),
  );
  expect(vercelHrefs).toEqual([]);

  // Show/Hide password visibility toggle flips input type password <-> text
  const passwordInput = page.locator("#login-password");
  await expect(passwordInput).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Reveal characters" }).click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide characters" }).click();
  await expect(passwordInput).toHaveAttribute("type", "password");

  // "Forgot password?" navigates to /login/forgot-password
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/login/forgot-password");
  await expect(page.getByRole("heading", { name: "Forgot password" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);

  // Return to /login and open patient registration (/register)
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/login");
  await page.getByRole("link", { name: "Create a patient account" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/register");
  await expect(page.getByRole("heading", { name: "Create a patient account" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveCount(0);
});

const demoMode = process.env.WUMI_DEMO_MODE === "true";

test(demoMode ? "opted-in demo authenticator verifies a seeded clinician" : "manual staff MFA protects clinical data and opens the clinician workspace", async ({
  page,
}) => {
  await page.goto("/login");
  if (!demoMode) await expect(page.getByText("Demo accounts", { exact: true })).toHaveCount(0);
  const email = process.env.WUMI_TEST_EMAIL ?? "doctor@wumihealth.dev";
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(seedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL("**/login/mfa**", { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Verify your sign-in" })).toBeVisible();

  const denied = await page.request.get("/api/v1/worklist");
  expect(denied.status()).toBe(403);
  expect((await denied.json()).error.code).toBe("mfa_required");

  if (demoMode) {
    // Demo Authenticator card renders live 6-digit code, countdown ring, and escape hatch
    await expect(page.getByText("Demo Authenticator", { exact: true })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByText("Live 6-digit code")).toBeVisible();
    await expect(page.getByText(/^\d{3} \d{3}$/)).toBeVisible();

    const countdownSvg = page.locator('svg[role="img"][aria-label*="seconds remaining"]');
    await expect(countdownSvg).toBeVisible();
    await expect(page.locator("svg title")).toHaveCount(0);

    await expect(
      page.getByRole("button", { name: "Use a different account" }).first(),
    ).toBeVisible();

    // Avoid submitting in the final second of a 30s TOTP step boundary
    const remainingText = (await countdownSvg.getAttribute("aria-label")) ?? "";
    const secondsLeft = Number.parseInt(remainingText, 10);
    if (Number.isFinite(secondsLeft) && secondsLeft <= 2) {
      await page.waitForTimeout((secondsLeft + 1) * 1000 + 300);
    }

    await page.getByRole("button", { name: "Fill & Verify" }).click();
  } else {
    await expect(page.getByText("Demo Authenticator", { exact: true })).toHaveCount(0);
    const settings = await page.request.get("/api/demo/totp");
    expect(await settings.json()).toEqual({ enabled: false });
    const code = execFileSync(process.execPath, ["scripts/dev-totp.mjs", email], { encoding: "utf8" }).trim();
    await page.getByLabel("6-digit authenticator code").fill(code);
    await page.getByRole("button", { name: "Verify code", exact: true }).click();
  }
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clinician actions" }).first()).toBeVisible();
});

test("connection recovery reopens an internal page and discards unrecognized destinations", async ({ page }) => {
  for (const [returnTo, expected] of [
    ["/worklist", "/worklist"],
    ["/patient/appointments", "/patient/appointments"],
    ["https://example.invalid", "/"],
    ["//example.invalid", "/"],
    ["/unavailable", "/"],
    ["/api/demo/totp", "/"],
  ]) {
    await page.goto("/unavailable?returnTo=" + encodeURIComponent(returnTo));
    await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute("href", expected);
  }
});
