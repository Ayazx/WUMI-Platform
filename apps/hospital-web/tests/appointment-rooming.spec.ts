import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { seedQuery } from "./support/seed";
import { signInStaff } from "./support/staff";

const patient = "e0000000-0000-0000-0000-0000000000d1";
const clinic = "00000000-0000-0000-0000-0000000000c1";

test("scoped intake captures a measured set that the assigned clinician can review", async ({ page, browser, baseURL }) => {
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  test.setTimeout(90_000);
  const appointment = randomUUID();
  const issuedGrant = seedQuery(`
    INSERT INTO authz.user_permission_overrides (user_id, permission, effect, facility_id, granted_by, reason)
    SELECT nurse.id, 'rooming.vitals.write', 'grant', :'clinic', admin.id, 'Authorized synthetic browser fixture'
      FROM auth.users AS nurse CROSS JOIN auth.users AS admin
     WHERE nurse.email = 'nurse@wumihealth.dev' AND admin.email = 'clinic.admin@wumihealth.dev'
    ON CONFLICT DO NOTHING RETURNING 'granted';
  `, { clinic });
  expect(issuedGrant).toBe("granted");

  const nurseContext = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    seedQuery(`
      INSERT INTO public.appointments (id, patient_id, organization_id, practitioner_id, status, start_time, end_time, timezone)
      SELECT :'appointment', :'patient', :'clinic', p.id, 'arrived', local_start, local_start + interval '5 minutes', 'Asia/Karachi'
        FROM public.practitioners AS p JOIN auth.users AS u ON u.id = p.user_id
        CROSS JOIN LATERAL (
          SELECT ((date_trunc('day', now() AT TIME ZONE 'Asia/Karachi') + interval '10 minutes') AT TIME ZONE 'Asia/Karachi') AS local_start
        ) clock
       WHERE u.email = 'doctor@wumihealth.dev';
    `, { appointment, patient, clinic });

    const nurse = await nurseContext.newPage();
    await signInStaff(nurse, "nurse@wumihealth.dev");
    await nurse.goto(`/queue/rooming/${appointment}`);
    await expect(nurse.getByRole("heading", { name: "Rooming vitals", exact: true })).toBeVisible();
    await nurse.getByLabel("Pulse (beats/min)", { exact: true }).fill("71");
    await nurse.getByLabel(/I measured these vitals now/).check();
    await nurse.getByRole("button", { name: "Record rooming vitals", exact: true }).click();
    await expect(nurse.getByText("Rooming readings recorded for clinician review.")).toBeVisible();

    await page.goto("/queue");
    const row = page.getByRole("row").filter({ has: page.locator(`a[href="/queue/rooming/${appointment}"]`) });
    await row.getByRole("button", { name: "Open consultation", exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === `/patients/${patient}` && url.searchParams.has("visit"));
    await page.getByText("Rooming vitals awaiting review", { exact: true }).click();
    await expect(page.getByText("71 beats/min", { exact: true })).toBeVisible();
  } finally {
    await nurseContext.close();
    seedQuery(`
      DELETE FROM public.encounters WHERE appointment_id = :'appointment';
      DELETE FROM public.appointments WHERE id = :'appointment';
      DELETE FROM authz.user_permission_overrides
       WHERE facility_id = :'clinic' AND permission = 'rooming.vitals.write'
         AND reason = 'Authorized synthetic browser fixture'
         AND user_id = (SELECT id FROM auth.users WHERE email = 'nurse@wumihealth.dev');
    `, { appointment, clinic });
  }
});
