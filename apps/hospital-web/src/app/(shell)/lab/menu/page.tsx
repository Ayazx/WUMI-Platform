import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { QueueViewLinks } from "@/components/queue-view-links";
import { controlClass, fieldClass, labRefusals, outlineButtonClass, primaryButtonClass } from "@/components/lab/copy";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatPrice } from "../../../(patient)/patient/lab-tests/lab-booking.mjs";
import { saveHomeCollectionAreas, saveLabOffering } from "./actions";
import { labViews, publishLabels, requiresOrderLabels } from "./lab-menu.mjs";

export const instant = false;

type Offering = {
  offering_id: string; loinc_code: string; code_display: string; name: string; specimen: string; preparation: string | null;
  turnaround_hours: number | null; price_minor: number | null; currency: string; home_collection_available: boolean;
  requires_order: string; self_order_enabled: boolean; publish_status: string; version: number; listed: boolean;
};
type Menu = {
  is_lab?: boolean; can_manage: boolean; listed: boolean; slug: string; organization_verified: boolean;
  self_order_switch_on: boolean; patient_booking_switch_on: boolean; offerings: Offering[];
  approved_tests: { loinc_code: string; display: string }[];
  home_collection_areas: { city: string; areas: string[]; fee_minor: number; hours: string | null }[];
};

const saved: Record<string, string> = {
  offering: "The test was saved. Published tests with an approved analyzer policy show on your public lab page.",
  areas: "Home collection areas were saved.",
};

const rupees = (minor: number | null) => (minor === null ? "" : String(minor / 100));

function OfferingFields({ o }: { o?: Offering }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className={fieldClass}>Name patients see
        <input name="name" required minLength={2} maxLength={120} defaultValue={o?.name} className={controlClass} autoComplete="off" />
      </label>
      <label className={fieldClass}>Sample
        <input name="specimen" required minLength={2} maxLength={80} defaultValue={o?.specimen} placeholder="Serum" className={controlClass} autoComplete="off" />
      </label>
      <label className={fieldClass}>Price in PKR (optional)
        <input name="price" inputMode="decimal" defaultValue={rupees(o?.price_minor ?? null)} className={`${controlClass} tabular-nums`} autoComplete="off" />
      </label>
      <label className={`${fieldClass} sm:col-span-2`}>How to prepare (optional)
        <textarea name="preparation" maxLength={600} rows={2} defaultValue={o?.preparation ?? ""} className={controlClass} />
      </label>
      <label className={fieldClass}>Results in (hours, optional)
        <input name="turnaround_hours" inputMode="numeric" defaultValue={o?.turnaround_hours ?? ""} className={`${controlClass} tabular-nums`} />
      </label>
      <label className={fieldClass}>Doctor&apos;s order
        <select name="requires_order" defaultValue={o?.requires_order ?? "always"} className={controlClass}>
          {Object.entries(requiresOrderLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className={fieldClass}>Status
        <select name="publish_status" defaultValue={o?.publish_status ?? "draft"} className={controlClass}>
          {Object.entries(publishLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <div className="grid gap-2 text-sm text-ink-2">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="home_collection" defaultChecked={o?.home_collection_available} className="h-5 w-5" />Home collection
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="self_order" defaultChecked={o?.self_order_enabled} className="h-5 w-5" />
          Allow booking without an order (only for &ldquo;No order needed&rdquo;)
        </label>
      </div>
    </div>
  );
}

export default async function LabMenuPage({ searchParams }: { searchParams: Promise<{ saved?: string; err?: string }> }) {
  const { saved: savedKey, err } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_lab_get_menu", { p_facility_id: facility.id }) : null;
  const menu = result?.data as Menu | undefined;
  const unlisted = menu ? menu.approved_tests.filter((t) => !menu.offerings.some((o) => o.loinc_code === t.loinc_code)) : [];
  const areaRows = [0, 1, 2, 3, 4].map((i) => menu?.home_collection_areas[i]);

  return (
    <div className="space-y-5">
      <PageHeader kicker="Laboratory" title="Test menu" subtitle={facility?.name} backHref="/lab" backLabel="Back to lab orders"
        actions={menu?.listed ? <Link href={`/labs/${menu.slug}`} className="text-sm font-semibold text-accent-ink underline">View public page</Link> : undefined} />
      <QueueViewLinks label="Lab desk" views={labViews("menu")} />
      {savedKey && Object.hasOwn(saved, savedKey) && <Banner>{saved[savedKey]}</Banner>}
      {err && <Banner tone="danger">{labRefusals[err] ?? refusal(err)}</Banner>}

      {!facility || !menu ? (
        <Banner tone="warn">Choose a laboratory where you hold a lab role to manage its test menu.</Banner>
      ) : menu.is_lab === false ? (
        <EmptyState title="Online test menus are for diagnostic labs"
          description={`${facility.name} is not registered as a diagnostic lab, so patients cannot find or book its in-house lab online. Doctors' orders still reach the lab desk. To list a lab, register it as a lab organization.`}
          actionHref="/onboarding/register-organization" actionLabel="Register a lab" />
      ) : (
        <>
          {!menu.organization_verified && (
            <Banner tone="warn">This lab is not listed publicly until Wumi verifies its organization registration.</Banner>
          )}
          <p className="text-sm text-ink-2">
            Patient booking is {menu.patient_booking_switch_on ? "on" : "off"} across Wumi. Booking without an order is{" "}
            {menu.self_order_switch_on ? "allowed" : "switched off"} across Wumi.{menu.self_order_switch_on ? " Offer a test without a doctor's order only if your lab director has approved that for the test." : ""}
          </p>

          <SectionCard title="Published and draft tests" titleId="offerings"
            description="Only tests with an approved, unretired analyzer policy at this lab can be published. Codes come from the coded test catalog.">
            {menu.offerings.length === 0 ? (
              <EmptyState title="No tests on the menu yet" description="Add a test below from the analytes your lab director approved." />
            ) : (
              <ul className="divide-y divide-line">
                {menu.offerings.map((o) => (
                  <li key={o.offering_id} className="py-4">
                    <p className="font-semibold text-ink">{o.name} <span className="font-mono text-xs text-ink-3">{o.loinc_code}</span></p>
                    <p className="mb-2 text-sm text-ink-3">
                      {publishLabels[o.publish_status] ?? o.publish_status}{o.listed ? " · shown to patients" : ""} · {formatPrice(o.price_minor, o.currency) ?? "No price shown"}
                    </p>
                    {menu.can_manage && (
                      <details>
                        <summary className="min-h-11 cursor-pointer text-sm font-semibold text-accent-ink">Edit this test</summary>
                        <form action={saveLabOffering.bind(null, facility.id)} className="mt-3 space-y-3">
                          <input type="hidden" name="request" value={randomUUID()} />
                          <input type="hidden" name="offering_id" value={o.offering_id} />
                          <input type="hidden" name="version" value={o.version} />
                          <OfferingFields o={o} />
                          <SubmitButton className={outlineButtonClass}>Save test</SubmitButton>
                        </form>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {menu.can_manage && (
            <SectionCard title="Add a test" titleId="add-test">
              {unlisted.length === 0 ? (
                <p className="text-sm text-ink-3">{menu.offerings.length === 0 ? "No analyte is approved at this lab yet." : "Every approved analyte is already on the menu."} A lab director approves new analytes on the analyzer policy page.</p>
              ) : (
                <form action={saveLabOffering.bind(null, facility.id)} className="space-y-3">
                  <input type="hidden" name="request" value={randomUUID()} />
                  <input type="hidden" name="version" value="0" />
                  <label className={fieldClass}>Test
                    <select name="loinc_code" required defaultValue="" className={controlClass}>
                      <option value="" disabled>Choose an approved analyte</option>
                      {unlisted.map((t) => <option key={t.loinc_code} value={t.loinc_code}>{t.display} ({t.loinc_code})</option>)}
                    </select>
                  </label>
                  <OfferingFields />
                  <SubmitButton className={primaryButtonClass}>Add test</SubmitButton>
                </form>
              )}
            </SectionCard>
          )}

          <SectionCard title="Home sample collection" titleId="areas"
            description="List each city you collect in. Leave areas blank to cover the whole city. Patients see these areas, fees and hours.">
            {menu.can_manage ? (
              <form action={saveHomeCollectionAreas.bind(null, facility.id)} className="space-y-3">
                <input type="hidden" name="request" value={randomUUID()} />
                {areaRows.map((a, i) => (
                  <fieldset key={i} className="grid gap-3 sm:grid-cols-4">
                    <legend className="sr-only">Collection area {i + 1}</legend>
                    <label className={fieldClass}>City
                      <input name={`city_${i}`} defaultValue={a?.city} maxLength={80} className={controlClass} />
                    </label>
                    <label className={fieldClass}>Areas (comma separated)
                      <input name={`areas_${i}`} defaultValue={a?.areas.join(", ")} className={controlClass} />
                    </label>
                    <label className={fieldClass}>Visit fee in PKR
                      <input name={`fee_${i}`} inputMode="decimal" defaultValue={a ? String(a.fee_minor / 100) : ""} className={`${controlClass} tabular-nums`} />
                    </label>
                    <label className={fieldClass}>Hours
                      <input name={`hours_${i}`} defaultValue={a?.hours ?? ""} maxLength={120} placeholder="Mon to Sat, 7 am to 1 pm" className={controlClass} />
                    </label>
                  </fieldset>
                ))}
                <SubmitButton className={primaryButtonClass}>Save collection areas</SubmitButton>
              </form>
            ) : menu.home_collection_areas.length === 0 ? (
              <p className="text-sm text-ink-3">This lab does not offer home collection.</p>
            ) : (
              <ul className="text-sm text-ink-2">{menu.home_collection_areas.map((a) => <li key={a.city}>{a.city}: {a.areas.join(", ") || "all areas"}</li>)}</ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
