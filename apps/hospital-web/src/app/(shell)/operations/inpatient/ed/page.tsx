import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { BoardRefresh, ClinicalForm } from "@/components/inpatient/clinical-form";
import { Escalations } from "@/components/inpatient/escalations";
import { IdentityDialog } from "@/components/inpatient/identity-dialog";
import { Confirmation, control, disclosure, field, frame, HospitalNav, primary, secondary, TextField } from "@/components/inpatient/workstation-ui";
import { getWorkstation, hospitalContext, hospitalPaths, type Escalation, vitalFields, writeDateTime } from "../workstation";
import { disposition, reconcile, triage } from "./actions";

export const instant = false;

type Case = {
  id: string; version: number; acuity_level: number; created_at: string; escalated_at: string | null;
  identity_status: "verified" | "unverified_emergency" | "reconciled"; disposition: keyof typeof dispositionLabels;
  patient_app_id: string | null; alias: string | null; chief_complaint: string;
  vitals: Record<string, number>; escalations: Escalation[] | null;
};
type Encounter = { id: string; patient_app_id: string; period_start: string | null };
type Board = { cases: Case[]; encounters: Encounter[]; can_transfer: boolean };
const dispositionLabels = {
  waiting: "Waiting", in_bay: "In bay", admitted: "Admitted", transferred_external: "Transferred externally",
  discharged: "Discharged", left_without_being_seen: "Left without being seen",
};
const confirmations: Record<string, string> = {
  registered: "ED triage registered.", reassessed: "Triage reassessment saved.", reconciled: "Patient identity reconciled.",
  disposition: "ED disposition saved.", escalation: "Consult or transfer milestone saved.",
};

function CaseFields({ item }: { item: Case }) {
  return <>
    <input type="hidden" name="caseId" value={item.id} />
    <input type="hidden" name="version" value={item.version} />
  </>;
}

function EncounterPicker({ encounters, required }: { encounters: Encounter[]; required: boolean }) {
  return <label className={field}>Verified emergency encounter
    <select name="encounter" className={control} required={required} defaultValue="">
      <option value="">{required ? "Select the matched patient encounter" : "Select an encounter or enter a temporary alias"}</option>
      {encounters.map(item => <option key={item.id} value={item.id}>{item.patient_app_id} · {writeDateTime(item.period_start)}</option>)}
    </select>
  </label>;
}

function AssessmentFields({ item }: { item?: Case }) {
  return <>
    <label className={field}>Clinician-assigned ESI
      <select className={control} name="acuity" required defaultValue={item?.acuity_level ?? ""}>
        <option value="">Select acuity</option>
        {[1, 2, 3, 4, 5].map(level => <option key={level} value={level}>ESI {level}</option>)}
      </select>
    </label>
    <TextField name="complaint" label="Chief complaint" multiline maximum={1000} initial={item?.chief_complaint} />
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <legend className="mb-2 text-sm font-semibold text-ink">Measured vital signs</legend>
      {vitalFields.map(([key, label, min, max]) => <label key={key} className={field}>{label}
        <input className={control} name={key} type="number" step="any" min={min} max={max} defaultValue={item?.vitals[key]} />
      </label>)}
    </fieldset>
  </>;
}

export default async function EdPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const context = await hospitalContext();
  const [work, query, response] = await Promise.all([getWorkstation(context), searchParams,
    context.facility ? context.supabase.rpc("api_get_ed_triage_board", { p_facility_id: context.facility.id }) : Promise.resolve(null)]);
  const board = !response?.error ? response?.data as Board | null | undefined : null;
  const active = board?.cases.filter(item => ["waiting", "in_bay"].includes(item.disposition)) ?? [];
  const closed = board?.cases.filter(item => !["waiting", "in_bay"].includes(item.disposition)) ?? [];

  function triageCard(item: Case, current: boolean) {
    const provisional = item.identity_status === "unverified_emergency";
    const choices = item.disposition === "waiting" ? ["in_bay", "left_without_being_seen"] :
      [!provisional && "admitted", !provisional && "discharged", "transferred_external", "left_without_being_seen"].filter(Boolean) as string[];
    return <article className={frame} key={item.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="break-words font-semibold text-ink">{item.patient_app_id ?? item.alias} · ESI {item.acuity_level}</h3>
        <span className="text-sm font-semibold text-ink-2">{dispositionLabels[item.disposition]}</span>
      </div>
      <p className="text-sm text-ink-2">{writeDateTime(item.created_at)} · {provisional ? "Unverified emergency identity" : item.identity_status === "reconciled" ? "Identity reconciled" : "Identity verified"}</p>
      {item.acuity_level <= 2 && <p className="font-semibold text-danger">Urgent escalation recorded</p>}
      <p className="whitespace-pre-wrap break-words text-sm text-ink">{item.chief_complaint}</p>
      <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {vitalFields.filter(([key]) => item.vitals[key] !== undefined).map(([key, label]) =>
          <div key={key}><dt className="text-ink-2">{label}</dt><dd className="font-semibold text-ink">{item.vitals[key]}</dd></div>)}
      </dl>
      {provisional && <IdentityDialog>
        <ClinicalForm action={reconcile} requestId={crypto.randomUUID()}>
          <CaseFields item={item} />
          <EncounterPicker encounters={board?.encounters ?? []} required />
          <Confirmation name="verify">I matched this temporary case to the patient’s verified identity.</Confirmation>
          <button type="submit" className={primary}>Confirm identity match</button>
        </ClinicalForm>
      </IdentityDialog>}
      {current && <>
        <details className="rounded-[var(--radius-sm)] border border-line px-3 pb-1">
          <summary className={disclosure}>Update triage assessment</summary>
          <ClinicalForm action={triage} requestId={crypto.randomUUID()}>
            <CaseFields item={item} /><AssessmentFields item={item} />
            <button className={secondary} type="submit">Save reassessment</button>
          </ClinicalForm>
        </details>
        <details className="rounded-[var(--radius-sm)] border border-line px-3 pb-1">
          <summary className={disclosure}>Record disposition</summary>
          <ClinicalForm action={disposition} requestId={crypto.randomUUID()}>
            <CaseFields item={item} />
            <label className={field}>Next disposition<select name="disposition" className={control} required defaultValue="">
              <option value="">Select disposition</option>
              {choices.map(choice => <option key={choice} value={choice}>{dispositionLabels[choice as keyof typeof dispositionLabels]}</option>)}
            </select></label>
            <Confirmation name="verify">I verified the patient’s location and disposition.</Confirmation>
            <button className={secondary} type="submit">Save disposition</button>
          </ClinicalForm>
        </details>
      </>}
      {board?.can_transfer && <Escalations target={{ caseId: item.id }} items={item.escalations ?? []} open={current} />}
    </article>;
  }

  return <div data-triage-board className="space-y-5">
    <PageHeader backHref={hospitalPaths.home} backLabel="Back to inpatient operations" title="Emergency triage" subtitle={context.facility?.name} />
    <HospitalNav work={work} current="ed" />
    {query.done && Object.hasOwn(confirmations, query.done) && <Banner>{confirmations[query.done]}</Banner>}
    {!board ? <Banner tone="warn">Use an active hospital and a role specifically granted ED triage access.</Banner> : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-2">{active.length} active {active.length === 1 ? "case" : "cases"}. Refreshes every 30 seconds when the board is idle.</p>
        <BoardRefresh />
      </div>
      <SectionCard title="Register ED triage">
        <details>
          <summary className={disclosure}>Start triage</summary>
          <ClinicalForm action={triage} requestId={crypto.randomUUID()}>
            <EncounterPicker encounters={board.encounters} required={false} />
            <TextField name="alias" label="Temporary alias for unverified emergency identity" required={false} maximum={60} />
            <p className="text-sm text-ink-2">Choose exactly one identity option. Use a temporary alias only when urgent care must proceed while identity is being confirmed.</p>
            <AssessmentFields />
            <Confirmation name="verify">I verified the encounter or confirmed the emergency identity exception.</Confirmation>
            <button className={primary} type="submit">Register triage</button>
          </ClinicalForm>
        </details>
      </SectionCard>
      <SectionCard title="Active cases">{active.length ?
        <div className="grid gap-3 2xl:grid-cols-2">{active.map(item => triageCard(item, true))}</div>
        : <p className="text-sm text-ink-2">No active ED cases.</p>}</SectionCard>
      {closed.length > 0 && <SectionCard title="Recent dispositions and identity follow-up">
        <div className="grid gap-3 2xl:grid-cols-2">{closed.map(item => triageCard(item, false))}</div>
      </SectionCard>}
    </>}
  </div>;
}
