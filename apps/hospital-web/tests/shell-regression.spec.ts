import { testOrigin } from "./support/local-server";
import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";

const sql = (q: string) =>
  execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", "postgres", "-q", "-tAc", q],
    { encoding: "utf8" },
  ).trim();

/** ADR-0016 Phase 2 regression: one shell, keyboard reachable, responsive, receipt nav-free. */
const PASSWORD = "Wumi@DevTest2026";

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

for (const [email, label] of [
  ["clinic.admin@wumihealth.dev", "Invoices"],
  ["doctor@wumihealth.dev", "My clinical work"],
  ["lab.tech@wumihealth.dev", "Lab orders"],
] as const) {
  const short = email.split("@")[0];

  test(`${short}: shell links are keyboard reachable and layout fits mobile`, async ({ browser }) => {
    const { context, page } = await signIn(browser, email);
    try {
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav).toBeVisible();
      const link = nav.getByRole("link", { name: label, exact: true });
      await expect(link).toBeVisible();
      await link.focus();
      const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
      expect(focused).toBe(label);
      await page.keyboard.press("Enter");
      await expect(page).not.toHaveURL(/\/$/);

      await page.setViewportSize({ width: 390, height: 844 });
      for (const route of ["/", "/queue", "/sessions"]) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${route} overflows at 390px`).toBeLessThanOrEqual(1);
        await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(1);
      }
    } finally {
      await context.close();
    }
  });
}

test("receipt stays nav-free after shell migration", async ({ browser }) => {
  const { context, page } = await signIn(browser, "clinic.admin@wumihealth.dev");
  try {
    await page.goto("/billing/b1000000-0000-0000-0000-000000000001/receipt");
    await expect(page).toHaveURL(/\/receipt/);
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("unauthenticated direct route goes to sign-in, no shell content", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  try {
    await page.goto("/queue");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("cross-tenant typed route is refused by its own RPC, not by a hidden link", async ({ browser }) => {
  const { context, page } = await signIn(browser, "lab.tech@wumihealth.dev");
  try {
    await page.goto("/operations");
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(1);
    const status = page.getByRole("status").first();
    await expect(status).toBeVisible();
    await expect(status).toContainText(/not_authorized|not a member|permission/i);
  } finally {
    await context.close();
  }
});


test("facility switch clears patient-scoped context and sets the chosen org", async ({ browser }) => {
  const userId = sql("select id from auth.users where email='clinic.admin@wumihealth.dev'");
  const otherOrg = "00000000-0000-0000-0000-0000000000d1";
  sql(`insert into public.facility_memberships (user_id, facility_id, role, valid_from)
       values ('${userId}', '${otherOrg}', 'clinic_admin', now() - interval '1 day')
       on conflict do nothing`);
  try {
    const { context, page } = await signIn(browser, "clinic.admin@wumihealth.dev");
    try {
      await context.addCookies([
        "wumi_patient_id", "wumi_encounter_id", "wumi_invoice_id", "wumi_inbox_selection",
      ].map((name) => ({ name, value: "stale-context", url: testOrigin })));
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Switch facility" })).toBeVisible();
      await page.locator("#active-facility").selectOption(otherOrg);
      await page.getByRole("button", { name: "Switch facility" }).click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(800);
      const landed = page.url();
      expect(landed, `switch failed: ${landed}`).not.toContain("err=");
      const cookies = await context.cookies();
      const byName = (name: string) => cookies.find((c) => c.name === name)?.value;
      expect(byName("wumi_active_org")).toBe(otherOrg);
      for (const name of ["wumi_patient_id", "wumi_encounter_id", "wumi_invoice_id", "wumi_inbox_selection"]) {
        expect(byName(name), `${name} survived a facility switch`).toBeUndefined();
      }
    } finally {
      await context.close();
    }
  } finally {
    sql(`delete from public.facility_memberships where user_id='${userId}' and facility_id='${otherOrg}'`);
  }
});
