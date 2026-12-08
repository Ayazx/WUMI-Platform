import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  consumeRehabEntitlement,
  createRehabilitationPlan,
  recordRehabEntitlement,
  recordRehabPlateauAndReferral,
  updateRehabilitationPlan,
} from "./actions";

export const instant = false;

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const field = "rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 gap-1.5 text-sm font-medium text-ink-2";
const button = "rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg";
const chapter = {
  baseline: "Functional baseline",
  progress: "Progress",
  discharge: "Discharge",
  plateau: "Progress plateau",
  interrupted: "Interrupted care",
};
const dispositions = { goals_met: "Goals met", handover: "Handover to another team", discontinued: "Discontinued", other: "Other" };
const messages: Record<string, string> = {
  not_authorized: "This visit or facility does not grant you access to rehabilitation documentation.",
  rehabilitation_visit_not_editable: "Open an in-progress encounter with current chart access before documenting.",
  invalid_argument: "Check the required fields and review date.",
  stale_rehabilitation_plan: "The plan changed. Review its recent entries before saving again.",
  rehabilitation_plan_closed: "The plan has already been closed.",
  request_conflict: "This submission previously saved different information. Review the plan before trying again.",
  facility_frozen: "This facility is paused. Contact your administrator before saving.",
  rehab_entitlement_exhausted: "Authorized rehabilitation sessions are exhausted. Renewal is required before billing another session.",
  rehab_entitlement_expired: "This rehabilitation entitlement has expired. Renewal is required.",
  rehab_entitlement_exists: "That payer authorization reference is already recorded at this facility.",
};

type JournalEntry = {
  sequence: number;
  kind: keyof typeof chapter;
  recorded_at: string;
  content: {
    baseline?: string;
    note?: string;
    current?: string;
    disposition?: keyof typeof dispositions;
  };
};
type Plan = {
  id: string;
  version: number;
  title: string;
  status: string;
  target_metric: string;
  target_value: string;
  current_value: string | null;
  next_review_date: string;
  care_instructions: string;
  journal: JournalEntry[];
};

export default async function RehabilitationVisit({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!uuid.test(id)) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  const result = facility && await supabase.rpc("api_get_rehabilitation_workspace", {
    p_facility_id: facility.id,
    p_encounter_id: id,
  });
  // Entitlements are per patient; without the visit's patient none were ever listed (Matrix D95).
  const patientId = facility
    ? ((await supabase.rpc("api_get_encounter_visit", { p_encounter_id: id })).data?.patient_id as string | undefined) ?? null
    : null;
  const govRes = facility && await supabase.rpc("api_get_rehab_governance_context", {
    p_facility_id: facility.id,
    p_patient_id: patientId,
  });
  const templates = Array.isArray(govRes?.data?.templates)
    ? (govRes.data.templates as Array<{
        id: string;
        discipline: string;
        instrument_code: string;
        required_credential: string;
        interpreter_supported: boolean;
      }>)
    : [];
  const entitlements = Array.isArray(govRes?.data?.entitlements)
    ? (govRes.data.entitlements as Array<{
        id: string;
        authorized_sessions: number;
        used_sessions: number;
        remaining_sessions: number;
        valid_until: string;
        payer_ref: string;
      }>)
    : [];
  const plans: Plan[] = Array.isArray(result?.data?.plans) ? result.data.plans : [];
  const editable = result?.data?.editable === true;
  const now = new Date();
  const reviewDate = new Intl.DateTimeFormat("en-CA", { timeZone: facility?.timezone ?? "UTC" }).format(now);
  const date = new Intl.DateTimeFormat("en-PK", {
    timeZone: facility?.timezone ?? "UTC", dateStyle: "medium", timeStyle: "short",
  });
  // A calendar date (no time zone), shown like the timestamps beside it.
  const day = new Intl.DateTimeFormat("en-PK", { timeZone: "UTC", dateStyle: "medium" });

  return (
    <div className="space-y-5">
      <PageHeader title="Rehabilitation care plan" subtitle={facility?.name}
        backHref={`/visits/${id}`} backLabel="Back to visit" />
      {search.saved === "yes" && <Banner>Rehabilitation plan saved.</Banner>}
      {search.saved === "session" && <Banner>Covered session recorded against the payer authorization.</Banner>}
      {search.saved === "referral" && <Banner>Logged on the plan, and a return referral was sent. The patient sees it under Appointments.</Banner>}
      {search.saved === "entitlement" && <Banner>Payer authorization saved. Record each covered session under Authorized session entitlements.</Banner>}
      {search.err && <Banner tone="warn">{Object.hasOwn(messages, search.err)
        ? messages[search.err] : "The update could not be saved. Review the plan and try again."}</Banner>}
      {result?.data?.ok !== true ? (
        <Banner tone="warn">Rehabilitation is written on a visit you started yourself, at a facility that has granted you rehabilitation access. Start your own visit from the patient&apos;s chart, then open Rehabilitation from that visit.</Banner>
      ) : (
        <>
          {editable && <SectionCard title="Start a rehabilitation plan">
            <form action={createRehabilitationPlan.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="request" value={randomUUID()} />
              <label className={label}>Plan title<input className={field} name="title" maxLength={120} required /></label>
              <label className={label}>Next review date<input className={field} name="review" type="date" min={reviewDate} required /></label>
              <label className={`${label} sm:col-span-2`}>Functional baseline
                <textarea className={field} name="baseline" rows={3} maxLength={2000} required />
              </label>
              <label className={label}>Goal measure<input className={field} name="metric" maxLength={120} required /></label>
              <label className={label}>Goal target<input className={field} name="target" maxLength={120} required /></label>
              <label className={`${label} sm:col-span-2`}>Patient instructions
                <textarea className={field} name="instructions" rows={3} minLength={10} maxLength={1000} required />
              </label>
              <div><SubmitButton className={button}>Save rehabilitation plan</SubmitButton></div>
            </form>
          </SectionCard>}
          {templates.length > 0 && (
            <SectionCard title="Credentialed discipline templates" description="Approved instruments and required credentials at this facility">
              <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3 text-xs">
                    <p className="font-semibold capitalize text-ink">{tpl.discipline.replaceAll("_", " ")} · {tpl.instrument_code}</p>
                    <p className="mt-0.5 text-ink-3">Credential: {tpl.required_credential}{tpl.interpreter_supported ? " · Interpreter supported" : ""}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
          {entitlements.length > 0 && (
            <SectionCard title="Authorized session entitlements" description="Exhausted entitlements block over-billing until renewed">
              <div className="space-y-2">
                {entitlements.map((ent) => (
                  <div key={ent.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken p-3 text-xs">
                    <div>
                      <p className="font-semibold text-ink">{ent.payer_ref} · <span className="font-mono tabular-nums">{ent.used_sessions}/{ent.authorized_sessions}</span> sessions used</p>
                      <p className="text-ink-3">Valid until {day.format(new Date(`${ent.valid_until}T00:00:00Z`))} · Remaining: <span className="font-mono tabular-nums">{ent.remaining_sessions}</span></p>
                    </div>
                    {editable && ent.remaining_sessions === 0 && (
                      <span className="text-ink-2">All authorized sessions used. Renewal needed.</span>
                    )}
                    {editable && ent.remaining_sessions > 0 && (
                      <form action={consumeRehabEntitlement.bind(null, id)}>
                        <input type="hidden" name="entitlementId" value={ent.id} />
                        <SubmitButton className={button}>Record covered session</SubmitButton>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
          {plans.length === 0 && <p className="text-sm text-ink-2">No rehabilitation plans at this facility.</p>}
          {plans.map(plan => (
            <SectionCard key={plan.id} title={plan.title} description={plan.status === "completed"
              ? "Discharged" : `Next review ${day.format(new Date(`${plan.next_review_date}T00:00:00Z`))}`}>
              <dl className="mb-4 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-ink-3">Goal</dt><dd>{plan.target_metric} · {plan.target_value}</dd></div>
                <div><dt className="text-ink-3">Latest result</dt><dd>{plan.current_value ?? "No progress result recorded"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-ink-3">Patient instructions</dt><dd>{plan.care_instructions}</dd></div>
              </dl>
              <ol className="space-y-3 border-t border-line py-3 text-sm">
                {plan.journal.map(entry => <li key={entry.sequence}>
                  <p className="font-medium">{chapter[entry.kind]} · {date.format(new Date(entry.recorded_at))}</p>
                  <p className="whitespace-pre-wrap text-ink-2">{entry.content.baseline ?? entry.content.note}</p>
                  {entry.content.current && <p>Result: {entry.content.current}</p>}
                  {entry.content.disposition && <p>Disposition: {dispositions[entry.content.disposition]}</p>}
                </li>)}
              </ol>
              {editable && plan.status === "active" && (
                <div className="space-y-4 border-t border-line pt-4">
                  <div className="grid gap-4 lg:grid-cols-2">
                    <PlanUpdateForm encounter={id} plan={plan} type="progress" reviewDate={reviewDate} />
                    <PlanUpdateForm encounter={id} plan={plan} type="discharge" reviewDate={reviewDate} />
                  </div>
                  <details className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
                    <summary className="cursor-pointer font-semibold">Record payer authorization</summary>
                    <form action={recordRehabEntitlement.bind(null, id)} className="mt-3 grid gap-3 sm:grid-cols-3">
                      <input type="hidden" name="plan" value={plan.id} />
                      <label className={label}>Authorization reference
                        <input className={field} name="payerRef" minLength={2} maxLength={80} required placeholder="e.g. SLIC-PT-2026-0412" />
                      </label>
                      <label className={label}>Authorized sessions
                        <input className={field} name="sessions" type="number" inputMode="numeric" min={1} max={100} required />
                      </label>
                      <label className={label}>Valid until
                        <input className={field} name="validUntil" type="date" min={reviewDate} required />
                      </label>
                      <div className="sm:col-span-3"><SubmitButton className={button}>Save authorization</SubmitButton></div>
                    </form>
                  </details>
                  <details className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
                    <summary className="cursor-pointer font-semibold">Report plateau / interrupted care &amp; return referral</summary>
                    <form action={recordRehabPlateauAndReferral.bind(null, id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="request" value={randomUUID()} />
                      <input type="hidden" name="plan" value={plan.id} />
                      <label className={label}>Event type
                        <select name="eventKind" className={field} defaultValue="plateau">
                          <option value="plateau">Progress plateau</option>
                          <option value="interrupted">Interrupted care</option>
                        </select>
                      </label>
                      <label className={label}>Return referral specialty
                        <input className={field} name="targetSpecialty" placeholder="e.g. orthopedics" required />
                      </label>
                      <label className={`${label} sm:col-span-2`}>Clinical observation note
                        <textarea className={field} name="note" rows={2} maxLength={1000} required />
                      </label>
                      <label className={`${label} sm:col-span-2`}>Return referral reason (min 10 chars)
                        <textarea className={field} name="reasonText" rows={2} minLength={10} maxLength={1000} required />
                      </label>
                      <div><SubmitButton className={button}>Log plateau &amp; create return referral</SubmitButton></div>
                    </form>
                  </details>
                </div>
              )}
            </SectionCard>
          ))}
        </>
      )}
    </div>
  );
}

function PlanUpdateForm({ encounter, plan, type, reviewDate }: {
  encounter: string; plan: Plan; type: "progress" | "discharge"; reviewDate: string;
}) {
  return <details className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{type === "progress" ? "Record progress" : "Document discharge"}</summary>
    <form action={updateRehabilitationPlan.bind(null, encounter)} className="mt-3 grid gap-3">
      <input type="hidden" name="request" value={randomUUID()} />
      <input type="hidden" name="plan" value={plan.id} />
      <input type="hidden" name="version" value={plan.version} />
      <input type="hidden" name="kind" value={type} />
      <label className={label}>{type === "progress" ? "Progress note" : "Discharge summary"}
        <textarea className={field} name="note" rows={3} maxLength={2000} required />
      </label>
      <label className={label}>{type === "progress" ? "Current result" : "Final result"}
        <input className={field} name="current" maxLength={120} required />
      </label>
      {type === "progress" ? (
        <label className={label}>Next review date<input className={field} name="review" type="date" min={reviewDate} required
          defaultValue={plan.next_review_date >= reviewDate ? plan.next_review_date : undefined} /></label>
      ) : <>
        <label className={label}>Disposition<select name="disposition" className={field} required defaultValue="">
          <option value="" disabled>Choose a disposition</option>
          {Object.entries(dispositions).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></label>
        <label className={label}>Patient discharge instructions
          <textarea className={field} name="instructions" rows={3} minLength={10} maxLength={1000} required />
        </label>
      </>}
      <div><SubmitButton className={button}>{type === "progress" ? "Save progress" : "Close rehabilitation plan"}</SubmitButton></div>
    </form>
  </details>;
}
