import { formatTimestamp } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { QueueViewLinks } from "@/components/queue-view-links";
import {
  controlClass, fieldClass, outlineButtonClass, pharmacyConfirmations, pharmacyRefusal,
} from "@/components/pharmacy/copy";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { assignPrescriptionOwner } from "./actions";

export const instant = false;

type Unowned = { medication_request_id: string; status: string; priority: string | null; medication: string | null; accepted_at: string | null; previous_owner_uid: string | null };
type Partial = { medication_request_id: string; medication: string | null; fill_number: number; dispensed_qty: number; authorized_qty: number; remaining_qty: number; unit: string | null; last_fill_at: string };
type Hold = { medication_request_id: string; medication: string | null; on_hold_since: string; owner_uid: string | null };
type Substitution = {
  id: string; medication_request_id: string; substitution_kind: string; prescribed: string | null; dispensed: string | null;
  dosage_form: string | null; release_characteristic: string | null; restriction_class: string | null;
  prescriber_authorized: boolean; recorded_at: string;
};
type Shift = {
  ok: true; generated_at: string; can_assign: boolean; unowned: Unowned[]; partial_fills: Partial[];
  overdue_holds: Hold[]; substitutions: Substitution[]; pharmacists: { user_id: string; label: string }[];
};

const substitutionKinds: Record<string, string> = {
  generic_to_brand: "Generic to brand",
  brand_to_generic: "Brand to generic",
  brand_to_brand: "Brand to brand",
  generic_to_generic: "Generic to generic",
};

function stamp(value: string | null) {
  return value ? formatTimestamp(value) : "Not recorded";
}

function rx(id: string) {
  return <span className="font-mono">{id.slice(0, 8)}</span>;
}

export default async function PharmacyReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const { saved, err } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_list_pharmacy_shift_exceptions", { p_facility_id: facility.id }) : null;
  const shift = result?.data as Shift | undefined;
  const ready = Boolean(facility && shift?.ok && !result?.error);
  const staffName = (uid: string | null) =>
    uid ? shift?.pharmacists.find((p) => p.user_id === uid)?.label ?? "Former or off-roster pharmacist" : "Unassigned";

  return (
    <div className="space-y-5">
      <PageHeader kicker="Pharmacy" title="Shift reconciliation" subtitle={facility?.name}
        backHref="/pharmacy" backLabel="Back to prescriptions" />
      <QueueViewLinks label="Pharmacy workspaces" views={[
        { href: "/pharmacy", label: "Prescriptions", selected: false },
        { href: "/pharmacy/inventory", label: "Stock and recalls", selected: false },
        { href: "/pharmacy/reconciliation", label: "Shift reconciliation", selected: true },
      ]} />
      {saved && Object.hasOwn(pharmacyConfirmations, saved) && <Banner>{pharmacyConfirmations[saved]}</Banner>}
      {err && <Banner tone="danger">{pharmacyRefusal(err)}</Banner>}
      {!ready || !shift || !facility ? (
        <Banner tone="warn">Choose a pharmacy where you hold a pharmacist role to reconcile the shift.</Banner>
      ) : (
        <>
          <p className="text-sm text-ink-3">Snapshot taken {stamp(shift.generated_at)}. Every open prescription must have an accountable pharmacist before handover.</p>

          <SectionCard title="Prescriptions without an accountable owner" titleId="unowned"
            description="Open prescriptions whose owner is unassigned, left the facility or no longer holds a pharmacist role.">
            {shift.unowned.length === 0 ? <p className="text-sm text-ink-3">Every open prescription has an accountable pharmacist.</p> : (
              <ul className="divide-y divide-line">
                {shift.unowned.map((row) => (
                  <li key={row.medication_request_id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <p className="text-sm text-ink">
                      <span className="font-semibold">{row.medication ?? "Medication not coded"}</span> · Prescription {rx(row.medication_request_id)} · {row.status}
                      {row.priority && row.priority !== "routine" ? ` · ${row.priority}` : ""} · Accepted {stamp(row.accepted_at)} · Previous owner: {staffName(row.previous_owner_uid)}
                    </p>
                    {shift.can_assign && shift.pharmacists.length > 0 && (
                      <form action={assignPrescriptionOwner.bind(null, facility.id)} className="grid gap-3 sm:grid-cols-4 sm:items-end">
                        <input type="hidden" name="prescription" value={row.medication_request_id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={fieldClass}>Assign to
                          <select name="owner" required defaultValue="" className={controlClass}>
                            <option value="" disabled>Choose a pharmacist</option>
                            {shift.pharmacists.map((p) => <option key={p.user_id} value={p.user_id}>{p.label}</option>)}
                          </select>
                        </label>
                        <label className={`${fieldClass} sm:col-span-2`}>Handover note (optional)
                          <input name="note" maxLength={500} className={controlClass} autoComplete="off" />
                        </label>
                        <SubmitButton className={outlineButtonClass}>Assign owner</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Partial-fill balances" titleId="partial-fills"
            description="Prescriptions handed over in part. The balance stays owed to the patient until filled or closed.">
            {shift.partial_fills.length === 0 ? <p className="text-sm text-ink-3">No partial fills are outstanding.</p> : (
              <ul className="divide-y divide-line text-sm">
                {shift.partial_fills.map((row) => (
                  <li key={row.medication_request_id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{row.medication ?? "Medication not coded"} · Prescription {rx(row.medication_request_id)} · Fill {row.fill_number}</span>
                    <span className="tabular-nums text-ink-3">
                      {row.dispensed_qty} of {row.authorized_qty} {row.unit ?? ""} supplied · <span className="font-semibold text-ink">{row.remaining_qty} owed</span> · {stamp(row.last_fill_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Overdue holds" titleId="holds" description="Prescriptions on hold for more than 8 hours.">
            {shift.overdue_holds.length === 0 ? <p className="text-sm text-ink-3">No holds are overdue.</p> : (
              <ul className="divide-y divide-line text-sm">
                {shift.overdue_holds.map((row) => (
                  <li key={row.medication_request_id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{row.medication ?? "Medication not coded"} · Prescription {rx(row.medication_request_id)} · Owner: {staffName(row.owner_uid)}</span>
                    <span className="tabular-nums text-ink-3">On hold since {stamp(row.on_hold_since)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Substitution audit log" titleId="substitutions"
            description="Every product substituted at the counter, with the formulation checks it passed. The 50 most recent are shown.">
            {shift.substitutions.length === 0 ? <p className="text-sm text-ink-3">No substitutions recorded.</p> : (
              <ul className="divide-y divide-line text-sm">
                {shift.substitutions.map((row) => (
                  <li key={row.id} className="space-y-1 py-2">
                    <p className="text-ink">
                      {substitutionKinds[row.substitution_kind] ?? row.substitution_kind}: {row.prescribed ?? "Prescribed product"} replaced by <span className="font-semibold">{row.dispensed ?? "catalog product"}</span>
                    </p>
                    <p className="text-ink-3">
                      Prescription {rx(row.medication_request_id)} · Form {row.dosage_form ?? "not stated"} · Release {row.release_characteristic ?? "immediate"}
                      {row.restriction_class && <> · {row.restriction_class === "controlled" ? "Controlled" : "Restricted"} medicine, prescriber authorization {row.prescriber_authorized ? "on file" : "missing"}</>}
                      {" "}· <span className="tabular-nums">{stamp(row.recorded_at)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
