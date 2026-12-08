import { formatTimestamp } from "@/lib/clinic-time";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { HospitalNav, linkStyle } from "@/components/inpatient/workstation-ui";
import { getWorkstation, hospitalContext, hospitalPaths } from "./workstation";
import { applyTransition, setBed } from "./actions";

export const instant = false;

type Stay = {
  id: string;
  patient_id: string;
  patient_app_id: string;
  encounter_id: string;
  admitted_at: string;
  version: number;
  encounter_status: string;
};
type Bed = { id: string; ward: string; label: string; active: boolean; occupied: boolean; stay: Stay | null };
type Source = { id: string; patient_app_id: string; period_start: string | null };
type Board = { beds: Bed[]; sources: Source[]; configure: boolean; operate: boolean };

const control = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
const button = "w-fit rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
const outlineButton = "w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink";
const field = "grid min-w-0 gap-1 text-sm font-medium text-ink-2";
const errors: Record<string, string> = {
  not_authorized: "Your active facility or role does not grant access to this inpatient operation.",
  invalid_argument: "Review all required fields and confirm the requested operation.",
  conflict: "This bed or admission changed. Reload the board and review its current state.",
  idempotency_conflict: "This action was already submitted with different details. Reload the board before retrying.",
  inpatient_bed_exists: "A bed with that label already exists in this ward.",
  inpatient_bed_occupied: "An occupied bed cannot be taken out of service.",
  inpatient_bed_unavailable: "The selected bed is no longer available. Reload and select an available bed.",
  inpatient_stay_exists: "The patient already has an active admission at this hospital.",
  inpatient_source_closed: "This encounter has already been admitted or closed on the ED board. Admit from the patient's new encounter.",
  inpatient_transfer_unavailable: "This admission cannot be moved. Review its current bed and clinical encounter.",
  inpatient_discharge_note_required: "The linked inpatient encounter must contain a signed note and end time before the bed can be released.",
  inpatient_discharge_requirements_pending: "Open the discharge checks for this stay and resolve all outstanding items before releasing the bed.",
  facility_frozen: "This hospital has paused changes. Follow its downtime procedure.",
  rate_limited: "Too many changes were attempted. Wait briefly and retry.",
};
const success: Record<string, string> = {
  bed: "Bed availability saved.",
  admit: "Inpatient admission recorded.",
  transfer: "Transfer recorded and previous bed released.",
  discharge: "Discharge recorded and bed released.",
};

function time(value: string | null) {
  return value ? formatTimestamp(value) : "Time unavailable";
}

function BedPicker({ beds }: { beds: Bed[] }) {
  return (
    <label className={field}>
      Destination bed
      <select name="destinationBed" className={control} required defaultValue="">
        <option value="">Select an available bed</option>
        {beds.map((bed) => <option key={bed.id} value={bed.id}>{bed.ward} · {bed.label}</option>)}
      </select>
    </label>
  );
}

function ConsentCheck({ children }: { children: string }) {
  return <label className="flex gap-2 text-sm text-ink-2"><input type="checkbox" name="confirm" required />{children}</label>;
}

function TransitionFields({ operation, stay }: { operation: string; stay?: Stay }) {
  return <>
    <input type="hidden" name="operation" value={operation} />
    <input type="hidden" name="requestId" value={crypto.randomUUID()} />
    {stay && <>
      <input type="hidden" name="stayId" value={stay.id} />
      <input type="hidden" name="version" value={stay.version} />
    </>}
  </>;
}

export default async function InpatientOperationsPage({ searchParams }: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const context = await hospitalContext();
  const { facility, supabase } = context;
  const [work, query, response] = await Promise.all([getWorkstation(context), searchParams,
    facility ? supabase.rpc("api_get_inpatient_board", { p_facility_id: facility.id }) : null]);
  const board = response?.error ? null : response?.data as Board | null;
  const available = board?.beds.filter((bed) => bed.active && !bed.occupied) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader backHref="/operations" backLabel="Back to operations" title="Inpatient bed operations"
        subtitle={facility?.name} />
      <HospitalNav work={work} current="home" bedAccess={!!board} />
      {query.err && <Banner tone="warn">{errors[query.err] ?? "The operation could not be confirmed. Reload and review the bed board."}</Banner>}
      {query.ok && success[query.ok] && <Banner tone="success">{success[query.ok]}</Banner>}
      {!board ? (
        <Banner tone="warn">Select a verified hospital and sign in with a role approved for inpatient operations.</Banner>
      ) : (
        <>
          {board.configure && (
            <SectionCard title="Add a bed">
              <form action={setBed} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <input type="hidden" name="change" value="create" />
                <label className={field}>Ward<input className={control} name="ward" required maxLength={40} /></label>
                <label className={field}>Bed label<input className={control} name="label" required maxLength={30} /></label>
                <SubmitButton className={button}>Add bed</SubmitButton>
              </form>
            </SectionCard>
          )}
          {board.operate && (
            <SectionCard title="Admit from a clinical encounter">
              {!board.sources.length || !available.length ? (
                <p className="text-sm text-ink-2">Admission requires an in-progress encounter at this hospital and an available bed.</p>
              ) : (
                <form action={applyTransition} className="grid gap-3">
                  <TransitionFields operation="admit" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={field}>Source encounter
                      <select name="sourceEncounter" className={control} required defaultValue="">
                        <option value="">Select a verified patient encounter</option>
                        {board.sources.map((item) => <option key={item.id} value={item.id}>{item.patient_app_id} · {time(item.period_start)}</option>)}
                      </select>
                    </label>
                    <BedPicker beds={available} />
                  </div>
                  <ConsentCheck>I verified the patient, documented the admission decision, and checked the destination bed.</ConsentCheck>
                  <SubmitButton className={button}>Record admission</SubmitButton>
                </form>
              )}
            </SectionCard>
          )}
          <SectionCard title="Ward beds">
            {board.beds.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {board.beds.map((bed) => {
                  const stay = bed.stay;
                  const state = bed.occupied ? "Occupied" : bed.active ? "Available" : "Out of service";
                  const signed = stay?.encounter_status === "finished" || stay?.encounter_status === "amended";
                  return (
                    <li key={bed.id} className="min-w-0 space-y-3 rounded-[var(--radius-sm)] border border-line p-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="min-w-0 break-words font-semibold text-ink">{bed.ward} · {bed.label}</h3>
                        <span className="text-sm font-medium text-ink-2">{state}</span>
                      </div>
                      {board.configure && !bed.occupied && (
                        <form action={setBed}>
                          <input type="hidden" name="bedId" value={bed.id} />
                          <input type="hidden" name="change" value={bed.active ? "disable" : "enable"} />
                          <SubmitButton className={outlineButton}>{bed.active ? "Take out of service" : "Return to service"}</SubmitButton>
                        </form>
                      )}
                      {stay && (
                        <>
                          <p className="text-sm text-ink-2">{stay.patient_app_id} · Admitted {time(stay.admitted_at)}</p>
                          <Link className="inline-block text-sm font-medium text-accent-ink underline"
                            href={signed ? `/visits/${stay.encounter_id}` : `/patients/${stay.patient_id}?visit=${stay.encounter_id}`}>
                            {signed ? "Read signed encounter" : "Open inpatient encounter"}
                          </Link>
                          <Link className={`block ${linkStyle}`} href={`${hospitalPaths.mar}?stay=${stay.id}`}>
                            Review medication reconciliation and discharge checks
                          </Link>
                          {!signed && available.length > 0 && (
                            <details className="rounded-[var(--radius-sm)] border border-line p-3">
                              <summary className="cursor-pointer text-sm font-semibold text-ink">Record bed transfer</summary>
                              <form action={applyTransition} className="mt-3 grid gap-2">
                                <TransitionFields operation="transfer" stay={stay} />
                                <BedPicker beds={available} />
                                <ConsentCheck>I verified the patient and confirmed the handoff with the receiving ward.</ConsentCheck>
                                <SubmitButton className={button}>Record transfer</SubmitButton>
                              </form>
                            </details>
                          )}
                          {signed ? (
                            <details className="rounded-[var(--radius-sm)] border border-line p-3">
                              <summary className="cursor-pointer text-sm font-semibold text-ink">Record discharge</summary>
                              <form action={applyTransition} className="mt-3 grid gap-2">
                                <TransitionFields operation="discharge" stay={stay} />
                                <ConsentCheck>I reviewed the signed clinical discharge documentation and confirmed this bed can be released.</ConsentCheck>
                                <SubmitButton className={button}>Record discharge and release bed</SubmitButton>
                              </form>
                            </details>
                          ) : (
                            <p className="text-sm text-ink-2">Review and sign the inpatient encounter before recording discharge.</p>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-ink-2">No beds are configured for this hospital.</p>}
          </SectionCard>
        </>
      )}
    </div>
  );
}
