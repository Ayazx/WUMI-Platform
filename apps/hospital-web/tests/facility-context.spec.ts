import { testOrigin } from "./support/local-server";
import { execFileSync } from "node:child_process";
import { expect, test, type Browser } from "@playwright/test";

/**
 * MASTER-006 — the selected facility is authoritative for reads and writes.
 * The browser cannot trust a query string or a form field for organization id.
 */
const EMAIL = "clinic.admin@wumihealth.dev";
const FORGED = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const sql = (q: string) =>
  execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", "postgres", "-q", "-tAc", q],
    { encoding: "utf8" },
  ).trim();

async function signIn(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(EMAIL);
  await page.getByLabel("Password").fill("Wumi@DevTest2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", EMAIL], { encoding: "utf8" });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return { context, page };
}

test.setTimeout(180_000);

test("a forged organizationId query cannot change the worklist scope", async ({ browser }) => {
  const { context, page } = await signIn(browser);
  try {
    const plain = await page.evaluate(() => fetch("/api/v1/worklist").then((r) => r.text()));
    const forged = await page.evaluate(
      (org) => fetch(`/api/v1/worklist?organizationId=${org}`).then((r) => r.text()),
      FORGED,
    );
    // The un-forged request must actually succeed; otherwise equality would be a vacuous test.
    const payload = JSON.parse(plain);
    const body = payload.data ?? payload;
    expect(body.items && typeof body.items === 'object', `worklist did not return data: ${plain.slice(0,120)}`).toBe(true);
    expect(forged).toBe(plain);
  } finally {
    await context.close();
  }
});

test("a forged facility cookie cannot select an unowned organization", async ({ browser }) => {
  const { context, page } = await signIn(browser);
  try {
    await page.goto("/");
    const before = await page.locator("h1").first().innerText();
    await context.addCookies([
      { name: "wumi_active_org", value: FORGED, url: testOrigin },
    ]);
    await page.reload();
    // Either the sole valid facility is resolved, or no facility state is shown —
    // never the forged id and never another tenant's data.
    const after = await page.locator("h1").first().innerText();
    expect(after).toBe(before);
  } finally {
    await context.close();
  }
});

test("an explicit facility choice survives refresh", async ({ browser }) => {
  const { context, page } = await signIn(browser);
  try {
    await page.goto("/");
    // Give the seeded account a second real facility so the switch branch is exercised, not skipped.
    await sql(`insert into public.facility_memberships (user_id, facility_id, role, valid_from)
               values ((select id from auth.users where email='clinic.admin@wumihealth.dev'),
                       '00000000-0000-0000-0000-0000000000d1','clinic_admin',now()-interval '1 day')
               on conflict do nothing`);
    try {
    await page.reload();
    const select = page.locator("#active-facility");
    await expect(select).toBeVisible();
    const options = select.locator("option");
    expect(await options.count()).toBeGreaterThanOrEqual(2);
    const other = await options.nth(1).getAttribute("value");
    await select.selectOption(other ?? "");
    await page.getByRole("button", { name: "Switch facility" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    const chosen = await page.locator("h1").first().innerText();
    await page.reload();
    expect(await page.locator("h1").first().innerText()).toBe(chosen);
    } finally {
      await sql(`delete from public.facility_memberships
                  where user_id=(select id from auth.users where email='clinic.admin@wumihealth.dev')
                    and facility_id='00000000-0000-0000-0000-0000000000d1'`);
    }
  } finally {
    await context.close();
  }
});
