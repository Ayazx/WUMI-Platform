import { testOrigin } from "./support/local-server";
import { expect, test, type Browser } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

/**
 * P-10 / G-56 + G-58 — the two pieces of front-desk friction that looked like a broken system.
 *
 * Slot recovery: the page renders the slot it read, a second actor takes it, and the click
 * that loses the race must land on an alternatives card that actually books. The conflict is
 * made deterministic with psql (the real race is owned by tests/race/appointment_booking_race.sh).
 *
 * Inbox refresh: a lab tech holds /lab while a colleague claims a new order. The first tab must
 * show "claimed" without a full reload — a window marker planted before the claim proves the
 * document was never torn down. Polling is owned by public.inbox_poll_interval_seconds (…0173),
 * [UNVERIFIED] 30s, so the wait budget is deliberately larger than one tick.
 *
 * Fixtures are created and removed by each test; nothing depends on another test's rows.
 */

const BASE = testOrigin;
const CLINIC = "00000000-0000-0000-0000-0000000000c1";
const PATIENT = "e0000000-0000-0000-0000-0000000000d1";
const PASSWORD = "Wumi@DevTest2026";

function sql(statement: string) {
  return execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", "postgres", "-q", "-t", "-A", "-c", statement],
    { encoding: "utf8" },
  );
}

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/login/mfa**");
  const code = execFileSync("node", ["scripts/dev-totp.mjs", email], { encoding: "utf8" });
  await page.getByPlaceholder("000000").fill(code.trim());
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  return page;
}

test.setTimeout(150_000);

test("a taken slot offers an alternative, and picking it books", async ({ page }) => {
  const practitioner = sql(
    "select p.id::text from public.practitioners p join auth.users u on u.id = p.user_id " +
      "where u.email = 'doctor@wumihealth.dev'",
  ).trim();
  expect(practitioner, "no seeded practitioner for the dev doctor").not.toBe("");

  // A weekday at least two days out: the seed's recurring grid covers Mon–Fri and the demo
  // walkthrough only consumes today's slots.
  const today = sql("select ((now() at time zone 'Asia/Karachi')::date)::text").trim();
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 2);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  const date = d.toISOString().slice(0, 10);

  const card = sql(`select card_token from public.patients where id = '${PATIENT}'`).trim();
  const params = new URLSearchParams({ date, practitioner });
  await page.goto(`${BASE}/schedule?${params.toString()}`);
  await page.getByLabel("Patient CNIC or card").fill(card);
  await page.getByRole("button", { name: "Find available times" }).click();

  const firstSlot = page.locator('details:has(input[name="patientId"])').first();
  await firstSlot.locator("summary").click();
  const openSlot = firstSlot.locator("form");
  await expect(openSlot).toBeVisible({ timeout: 15_000 });
  const start = await openSlot.locator('input[name="start"]').inputValue();
  const end = await openSlot.locator('input[name="end"]').inputValue();

  // Someone else takes exactly the slot this page still shows as open.
  const thief = randomUUID();
  let altStart: string | null = null;
  sql(
    `insert into public.appointments
       (id, patient_id, organization_id, practitioner_id, status, start_time, end_time, timezone)
     values ('${thief}', '${PATIENT}', '${CLINIC}', '${practitioner}', 'booked',
             '${start}', '${end}', 'Asia/Karachi')`,
  );

  try {
    await openSlot.getByRole("button").click();
    await expect(page).toHaveURL(/err=slot_taken/);

    const alternatives = page.locator('section[aria-label="Alternative times"]');
    await expect(alternatives).toBeVisible();
    const choices = alternatives.locator('form:has(input[name="patientId"])');
    expect(await choices.count(), "a taken slot must offer at least one alternative").toBeGreaterThan(0);

    const alternative = alternatives.locator('details:has(input[name="patientId"])').first();
    await alternative.locator("summary").click();
    const chosen = alternative.locator("form");
    altStart = await chosen.locator('input[name="start"]').inputValue();
    await chosen.getByRole("button").click();
    await expect(page).toHaveURL(/\/queue\?ok=booked/);

    const booked = sql(
      `select count(*)::text from public.appointments
        where practitioner_id = '${practitioner}' and start_time = '${altStart}'`,
    ).trim();
    expect(booked, "picking the alternative must create exactly one booking").toBe("1");
  } finally {
    // Remove only this test's two rows; the seeded calendar is left as it was found.
    sql(`delete from public.appointments where id = '${thief}'`);
    if (altStart) sql(`delete from public.appointments where start_time = '${altStart}'`);
  }
});

test("a claimed inbox item appears in an open tab without a reload", async ({ browser }) => {
  const orderId = randomUUID();
  const label = `G58 poll probe ${orderId}`;
  sql(
    `insert into public.service_requests
       (id, patient_id, organization_id, encounter_id, status, intent,
        code_system, code_code, code_display, reason_narrative_cipher, priority, fulfillment_actor, authored_on)
     select '${orderId}', patient_id, organization_id, encounter_id, status, intent,
            code_system, code_code, '${label}', authz.encrypt_phi('G-58 poll probe'), priority,
            fulfillment_actor, now()
       from public.service_requests where id = '5a000000-0000-0000-0000-0000000000a1'
     on conflict (id) do nothing`,
  );

  const watcher = await signIn(browser, "lab.tech@wumihealth.dev");
  const claimer = await signIn(browser, "lab.tech@wumihealth.dev");
  try {
    await watcher.goto(`${BASE}/lab?view=claim`);
    await claimer.goto(`${BASE}/lab?view=claim`);

    const watched = watcher.locator("li", { hasText: label });
    const claimRow = claimer.locator("li", { hasText: label });
    await expect(watched).toBeVisible({ timeout: 15_000 });
    await expect(claimRow.getByRole("button", { name: "Claim order" })).toBeVisible();

    // A value in window scope survives router.refresh() but not a document reload.
    await watcher.evaluate(() => {
      (window as unknown as { __g58Marker?: string }).__g58Marker = "alive";
    });

    await claimRow.getByRole("button", { name: "Claim order" }).click();
    await expect(claimer.getByRole("status")).toContainText(/claimed/i);

    // The poll is 30s ([UNVERIFIED] default), so allow a full tick plus render time.
    await expect(watched).toHaveCount(0, { timeout: 45_000 });
    expect(
      await watcher.evaluate(() => (window as unknown as { __g58Marker?: string }).__g58Marker),
      "the refresh must not be a full page reload",
    ).toBe("alive");
    await watcher.getByRole("link", { name: /in progress/i }).click();
    await expect(watched.getByRole("link", { name: "Enter results" })).toBeVisible();
  } finally {
    await watcher.context().close();
    await claimer.context().close();
    sql(`delete from public.service_requests where id = '${orderId}'`);
  }
});
