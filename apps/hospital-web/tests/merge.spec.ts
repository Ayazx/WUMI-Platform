import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

/**
 * ADR-0012 on screen: a merged record answers with the survivor, and the page says so.
 *
 * The merge itself is a database decision (pgTAP owns it, 17 assertions). This test owns the one
 * thing only a browser shows: opening a merged id lands on the surviving patient with a banner —
 * not on an empty chart, and not in a redirect loop.
 *
 * The fixture is written through psql in the local Supabase container because this app holds no
 * service-role key, and it is removed again whatever happens.
 */

const SURVIVOR = "e0000000-0000-0000-0000-0000000000d1";
const DUPLICATE = "ee000000-0000-0000-0000-0000000000aa";

function sql(statement: string) {
  return execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_wumi-health", "psql", "-U", "postgres", "-d", "postgres", "-q", "-c", statement],
    { encoding: "utf8" },
  );
}

test.beforeAll(() => {
  sql(`insert into public.patients
         (id, app_id, card_token, given_name, family_name, gender, birth_date,
          managing_organization, merged_into, merged_at, merged_by)
       values ('${DUPLICATE}', 'MRG-E2E', 'tok-mrg-e2e', 'Dev', 'Patient', 'female', '1990-01-01',
               '00000000-0000-0000-0000-0000000000c1', '${SURVIVOR}', now(),
               (select id from auth.users where email = 'clinic.admin@wumihealth.dev'))
       on conflict (id) do update set merged_into = excluded.merged_into, merged_at = now()`);
});

test.afterAll(() => {
  sql(`delete from public.patients where id = '${DUPLICATE}'`);
});

test("a merged record lands on the survivor and says so", async ({ page }) => {
  await page.goto(`/patients/${DUPLICATE}`);
  await expect(page).toHaveURL(new RegExp(`/patients/${SURVIVOR}\\?mergedFrom=${DUPLICATE}`));
  await expect(page.getByText(/has been merged into this one/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dev Patient" })).toBeVisible();
});
