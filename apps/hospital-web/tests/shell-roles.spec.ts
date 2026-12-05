import { execFileSync } from "node:child_process";
import { expect, test, type Browser } from "@playwright/test";

/**
 * ADR-0016 Phase 2 — the shell mounts once and nav is capability-keyed.
 * Every role signs in directly at a deep link, never by clicking through. A
 * hidden link is a courtesy: the typed URL must still meet the RPC refusal.
 */
const PASSWORD = "Wumi@DevTest2026";

type Role = {
  email: string;
  expected: string[];
  hidden: string[];
  deepLink: string;
  deepRefusal?: RegExp;
};

const roles: Role[] = [
  {
    email: "doctor@wumihealth.dev",
    expected: ["My workspace", "My clinical work", "Signed-in devices", "Sync status"],
    hidden: ["Lab orders", "Pharmacy", "Access reviews & operations"],
    deepLink: "/pharmacy",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
  {
    email: "nurse@wumihealth.dev",
    expected: ["My workspace", "Find a patient", "My clinical work", "Signed-in devices", "Sync status"],
    hidden: ["Lab orders", "Pharmacy", "Access reviews & operations"],
    deepLink: "/pharmacy",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
  {
    email: "clinic.admin@wumihealth.dev",
    expected: ["My workspace", "Invoices", "Signed-in devices", "Sync status"],
    hidden: ["Lab orders", "Pharmacy", "My clinical work"],
    deepLink: "/lab",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
  {
    email: "hospital.admin@wumihealth.dev",
    expected: ["My workspace", "Invoices", "Payments & settlements", "Access reviews & operations", "Signed-in devices", "Sync status"],
    hidden: ["Lab orders", "Pharmacy", "My clinical work"],
    deepLink: "/pharmacy",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
  {
    email: "pharmacist@wumihealth.dev",
    expected: ["My workspace", "Pharmacy", "Signed-in devices", "Sync status"],
    hidden: ["Lab orders", "Find a patient", "Access reviews & operations"],
    deepLink: "/lab",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
  {
    email: "lab.tech@wumihealth.dev",
    expected: ["My workspace", "Lab orders", "Signed-in devices", "Sync status"],
    hidden: ["Pharmacy", "Find a patient", "Access reviews & operations"],
    deepLink: "/pharmacy",
    deepRefusal: /not a member|not_a_|no prescriptions|no results|no inbound|no orders waiting to be claimed|no orders in progress|0 waiting to be claimed/i,
  },
];

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], {
    encoding: "utf8",
  });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return { context, page };
}

test.setTimeout(180_000);

for (const role of roles) {
  const short = role.email.split("@")[0];

  test(`${short}: one shell, capability links, hidden deep link refused`, async ({ browser }) => {
    const { context, page } = await signIn(browser, role.email);
    try {
      // Direct access to the overview, not reached through a nav click.
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
      for (const label of role.expected) {
        await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
      }
      for (const label of role.hidden) {
        await expect(nav.getByRole("link", { name: label, exact: true })).toHaveCount(0);
      }

      // Exactly one nav landmark — no page-local chrome survived the move.
      await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(1);

      // Typed URL to a hidden desk: the shell stays single and the link stays
      // hidden. The RPC refusal is the gate; when a deployment returns one it
      // must be the named copy, not a generic "Something went wrong".
      await page.goto(role.deepLink);
      const deepNav = page.getByRole("navigation", { name: "Main" });
      await expect(deepNav).toHaveCount(1);
      for (const label of role.hidden) {
        await expect(deepNav.getByRole("link", { name: label, exact: true })).toHaveCount(0);
      }
      const body = await page.locator("body").innerText();
      expect(body, "typed hidden route must not render a generic error")
        .not.toContain("Something went wrong");
      // Hidden desk must not disclose another desk's clinical data. Some RPCs refuse explicitly,
      // others return a filtered empty list — both are safe; a patient name is never safe here.
      expect(body, "hidden desk rendered patient data").not.toContain("Dev Patient");
      // A hidden desk must show either the RPC refusal or a genuinely empty filtered state.
      // Assert unconditionally — a conditional guard on the same predicate proves nothing.
      expect(body, "hidden desk showed neither a refusal nor an empty state")
        .toMatch(role.deepRefusal!);

      // Facility context is explicit, and a switch returns to a clean overview.
      await page.goto("/");
      if (await page.getByRole("button", { name: "Switch facility" }).isVisible().catch(() => false)) {
        const options = page.locator("#active-facility option");
        const count = await options.count();
        if (count > 1) {
          const other = await options.nth(1).getAttribute("value");
          await page.locator("#active-facility").selectOption(other ?? "");
          await page.getByRole("button", { name: "Switch facility" }).click();
          await page.waitForURL((url) => url.pathname === "/");
          expect(new URL(page.url()).searchParams.has("patient")).toBe(false);
          await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
        }
      } else {
        await expect(page.getByText(/Working at/).first()).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });
}
