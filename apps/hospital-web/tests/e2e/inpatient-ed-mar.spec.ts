import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { scanAA, themes } from "../support/release";
import { seedQuery } from "../support/seed";
import { signInStaff } from "../support/staff";

const home = "/operations/inpatient";
const patient = "e0000000-0000-0000-0000-0000000000d1";
const emptyState = { cookies: [], origins: [] };
const edAlias = "Synthetic unknown ED patient";
const drug = "Synthetic inpatient test medication";

async function selectHospital(context: BrowserContext, origin: string, facility: string) {
  await context.addCookies([{ name: "wumi_active_org", value: facility, url: origin }]);
}

async function theme(page: Page, value: typeof themes[number]) {
  await page.evaluate(selected => {
    localStorage.setItem("wumi-theme", selected);
    document.cookie = `wumi_site_theme=${selected}; Path=/; SameSite=Lax`;
  }, value);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", value);
}

test("emergency triage, verified admission, five rights, two-nurse handover, and guarded discharge", async ({ page, browser, baseURL }) => {
  test.setTimeout(300_000);
  const org = randomUUID();
  const facility = randomUUID();
  const otherFacility = randomUUID();
  const encounter = randomUUID();
  const bed = randomUUID();
  const order = randomUUID();
  const doctor = "doctor@wumihealth.dev";
  const nurseA = "nurse@wumihealth.dev";
  const nurseB = "dental.reception@wumihealth.dev";
  const origin = baseURL!;
  const facilityName = `Synthetic Hospital ${facility.slice(0, 6)}`;

  seedQuery(`
    BEGIN;
    INSERT INTO public.organizations(id,name,legal_registration_no,verification_status)
      VALUES (:'org',:'facility_name',:'org','verified');
    INSERT INTO public.facilities(id,name,type,organization_id,timezone)
      VALUES (:'facility',:'facility_name','hospital',:'org','Asia/Karachi'),
        (:'other_facility','Synthetic isolated hospital','hospital',:'org','Asia/Karachi');
    INSERT INTO public.facility_memberships(user_id,facility_id,role)
      SELECT id,:'facility',CASE WHEN email=:'doctor' THEN 'doctor' ELSE 'nurse' END
      FROM auth.users WHERE email IN (:'doctor',:'nurse_a',:'nurse_b');
    INSERT INTO authz.user_permission_overrides(user_id,permission,effect,facility_id)
      SELECT u.id,p.permission,'grant',:'facility' FROM auth.users u CROSS JOIN (
        VALUES (:'doctor','ed.triage.write'),(:'doctor','inpatient.operate'),
          (:'doctor','inpatient.mar.administer'),(:'doctor','inpatient.transfer.external'),
          (:'nurse_a','inpatient.handover.sign'),(:'nurse_b','inpatient.handover.sign')
      ) AS p(email,permission) WHERE u.email=p.email;
    INSERT INTO authz.inpatient_beds(id,facility_id,ward,label) VALUES (:'bed',:'facility','Medicine','Bed A');
    INSERT INTO public.encounters(id,patient_id,organization_id,status,class_code,period_start,recorded_by)
      SELECT :'encounter',:'patient',:'facility','in-progress','EMER',now(),id FROM auth.users WHERE email=:'doctor';
    COMMIT;
  `, { org, facility, other_facility: otherFacility, facility_name: facilityName, doctor, nurse_a: nurseA,
    nurse_b: nurseB, bed, encounter, patient });

  await selectHospital(page.context(), origin, otherFacility);
  await page.goto(`${home}/ed`);
  await expect(page.getByText("Use an active hospital and a role specifically granted ED triage access.")).toBeVisible();
  await selectHospital(page.context(), origin, facility);
  await page.goto(`${home}/ed`);
  await expect(page.getByRole("heading", { name: "Emergency triage", exact: true })).toBeVisible();
  await page.getByText("Start triage", { exact: true }).click();
  await page.getByLabel("Temporary alias for unverified emergency identity").fill(edAlias);
  await page.getByLabel("Clinician-assigned ESI").selectOption("2");
  await page.getByLabel("Chief complaint").fill("Synthetic ED assessment for workflow verification.");
  await page.getByLabel("Heart rate (beats/min)").fill("88");
  await page.getByLabel("I verified the encounter or confirmed the emergency identity exception.").check();
  await page.getByRole("button", { name: "Register triage", exact: true }).click();
  await expect(page.getByText("ED triage registered.", { exact: true })).toBeVisible();
  const edCard = page.getByRole("article").filter({ hasText: edAlias });
  await expect(edCard.getByText("Urgent escalation recorded")).toBeVisible();
  await expect(edCard.getByText("Unverified emergency identity", { exact: false })).toBeVisible();

  for (const value of themes) {
    await theme(page, value);
    await page.getByRole("button", { name: "Reconcile patient identity" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Reconcile patient identity" })).toBeVisible();
    await scanAA(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Reconcile patient identity" })).toBeHidden();
  }

  await page.getByRole("button", { name: "Reconcile patient identity" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Verified emergency encounter").selectOption(encounter);
  await dialog.getByLabel("I matched this temporary case to the patient’s verified identity.").check();
  await dialog.getByRole("button", { name: "Confirm identity match" }).click();
  await expect(page.getByText("Patient identity reconciled.", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Beds and admissions" }).click();
  await page.getByLabel("Source encounter").selectOption(encounter);
  await page.getByRole("combobox", { name: "Destination bed" }).selectOption(bed);
  await page.getByLabel("I verified the patient, documented the admission decision, and checked the destination bed.").check();
  await page.getByRole("button", { name: "Record admission", exact: true }).click();
  await expect(page.getByText("Inpatient admission recorded.", { exact: true })).toBeVisible();
  const stay = seedQuery(`
    SELECT id FROM authz.inpatient_stays WHERE facility_id=:'facility' AND patient_id=:'patient' AND discharged_at IS NULL;
  `, { facility, patient });
  const due = seedQuery(`
    UPDATE authz.inpatient_stays SET admitted_at=now()-interval '1 hour' WHERE id=:'stay';
    INSERT INTO public.medication_requests(id,patient_id,organization_id,encounter_id,status,intent,medication_code_display,dose_quantity,dose_unit,route)
      SELECT :'order',patient_id,facility_id,encounter_id,'active','order',:'drug',5,'mg','oral' FROM authz.inpatient_stays WHERE id=:'stay';
    SELECT to_char(date_trunc('minute',now()-interval '1 minute') AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD"T"HH24:MI');
  `, { stay, order, drug });

  await page.getByRole("link", { name: "Review medication reconciliation and discharge checks" }).click();
  await page.getByText("Schedule a dose from an inpatient order", { exact: true }).click();
  await page.getByLabel("Inpatient medication order").selectOption(order);
  await page.getByLabel("Scheduled time (PKT)").fill(due);
  await page.getByRole("button", { name: "Schedule dose", exact: true }).click();
  await expect(page.getByText("Dose scheduled.", { exact: true })).toBeVisible();
  for (const value of themes) {
    await theme(page, value);
    await page.getByText("Record administered", { exact: true }).click();
    await expect(page.getByText("Verify the five rights", { exact: true })).toBeVisible();
    await scanAA(page);
  }

  for (const label of ["Right patient.", "Right medication.", "Right dose.", "Right route.", "Right time."]) {
    await page.getByLabel(label, { exact: false }).check();
  }
  await page.getByLabel("Actual dose").fill("6");
  await page.getByRole("button", { name: "Save administered outcome" }).click();
  await expect(page.getByText("The recorded dose, unit or route differs from the scheduled order.")).toBeVisible();
  await expect(page.getByLabel("Actual dose")).toHaveValue("6");
  await page.getByLabel("Actual dose").fill("5");
  await page.getByRole("button", { name: "Save administered outcome" }).click();
  await expect(page.getByText("Medication outcome recorded.", { exact: true })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: drug }).getByText("administered").first()).toBeVisible();

  const outgoing = await browser.newContext({ baseURL: origin, storageState: emptyState });
  const incoming = await browser.newContext({ baseURL: origin, storageState: emptyState });
  try {
    const nursePage = await outgoing.newPage();
    await signInStaff(nursePage, nurseA);
    await selectHospital(outgoing, origin, facility);
    await nursePage.goto(`${home}/handover?stay=${stay}`);
    await nursePage.getByText("Start SBAR handover", { exact: true }).click();
    await nursePage.getByLabel("Shift", { exact: true }).fill("Synthetic evening handover");
    const nurseId = seedQuery("SELECT id FROM auth.users WHERE email=:'email';", { email: nurseB });
    await nursePage.getByLabel("Receiving nurse").selectOption(nurseId);
    for (const label of ["Situation", "Background", "Assessment", "Recommendation", "Open actions"]) {
      await nursePage.getByLabel(label, { exact: true }).fill(`Synthetic ${label.toLowerCase()}`);
    }
    await nursePage.getByRole("button", { name: "Sign and send handover" }).click();
    await expect(nursePage.getByText("Handover signed and sent to the receiving nurse.")).toBeVisible();
    await expect(nursePage.getByText("Awaiting acknowledgement", { exact: true })).toBeVisible();
    await expect(nursePage.getByText("Acknowledge handover", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Nursing handover acknowledgement required", { exact: true })).toBeVisible();

    const incomingPage = await incoming.newPage();
    await signInStaff(incomingPage, nurseB);
    await selectHospital(incoming, origin, facility);
    await incomingPage.goto(`${home}/handover?stay=${stay}`);
    for (const value of themes) {
      await theme(incomingPage, value);
      await incomingPage.getByText("Acknowledge handover", { exact: true }).click();
      await scanAA(incomingPage);
    }
    await incomingPage.getByLabel("I reviewed the SBAR and accept responsibility for the open actions.").check();
    await incomingPage.getByRole("button", { name: "Sign acknowledgement" }).click();
    await expect(incomingPage.getByText("Handover acknowledged.", { exact: true })).toBeVisible();
  } finally {
    await outgoing.close();
    await incoming.close();
  }

  await page.reload();
  await page.getByText("Review medication history and sign", { exact: true }).click();
  await page.getByLabel("Discharge decision").selectOption("new");
  await page.getByLabel("Clinical rationale and discharge instructions").fill("Synthetic reconciliation decision and instructions.");
  await page.getByLabel("I reviewed the patient’s medication history", { exact: false }).check();
  await page.getByRole("button", { name: "Sign medication reconciliation" }).click();
  await expect(page.getByText("Medication reconciliation signed.", { exact: true })).toBeVisible();
  await expect(page.getByText("Signed discharge note required", { exact: true })).toBeVisible();

  seedQuery(`
    SELECT set_config('request.jwt.claims',jsonb_build_object('sub',id)::text,false) FROM auth.users WHERE email=:'doctor';
    SELECT encounter_id AS encounter_id FROM authz.inpatient_stays WHERE id=:'stay' \\gset
    SELECT public.api_save_encounter(p_patient_id=>:'patient',p_organization_id=>:'facility',p_class_code=>'IMP',
      p_note=>'Signed synthetic discharge documentation',p_encounter_id=>:'encounter_id');
    SELECT public.api_finalize_encounter(:'encounter_id');
  `, { doctor, stay, patient, facility });
  await page.reload();
  await expect(page.getByText("Discharge checks complete.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Beds and admissions" }).click();
  await page.getByText("Record discharge", { exact: true }).click();
  await page.getByLabel("I reviewed the signed clinical discharge documentation and confirmed this bed can be released.").check();
  await page.getByRole("button", { name: "Record discharge and release bed" }).click();
  await expect(page.getByText("Discharge recorded and bed released.", { exact: true })).toBeVisible();
});
