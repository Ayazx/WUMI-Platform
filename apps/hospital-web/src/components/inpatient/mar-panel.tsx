import { cancelDose, recordDose, reconcileMedications, scheduleDose } from "@/app/(shell)/operations/inpatient/mar/actions";
import { type Escalation, type WorkstationStay, writeDateTime } from "@/app/(shell)/operations/inpatient/workstation";
import { Banner } from "@/components/ui/banner";
import { SectionCard } from "@/components/ui/section-card";
import { ClinicalForm } from "./clinical-form";
import { Confirmation, control, disclosure, field, frame, primary, secondary, TextField } from "./workstation-ui";

type Outcome = {
  id: string; outcome: string; recorded_at: string; self: boolean;
  dose_given: number | null; dose_unit: string | null; route: string | null; reason: string | null;
};
type Dose = {
  id: string; scheduled_for: string; product: string; dose_quantity: number; dose_unit: string; route: string;
  due: boolean; cancelled: boolean; safety_hold: boolean; order_current: boolean; outcomes: Outcome[];
};
type Medication = { display: string | null; dose_quantity: number | null; dose_unit: string | null; route: string | null; frequency: string | null };
type ReconciliationOrder = Medication & {
  order_id: string; source: "pre_admission" | "inpatient"; status: string;
  previous: { action: string; rationale: string } | null;
};
const readinessLabels = {
  unresolved_critical_labs: "Critical lab follow-up required",
  unacknowledged_handover: "Nursing handover acknowledgement required",
  missing_med_reconciliation: "Current medication reconciliation required",
  unsigned_discharge_note: "Signed discharge note required",
  undocumented_due_doses: "Due medication doses need an outcome",
};
const outcomeLabels: Record<string, string> = { administered: "Administered", held: "Held", refused: "Refused", omitted: "Omitted" };
const outcomeLabel = (outcome: string) => outcomeLabels[outcome] ?? outcome;
export type Readiness = Record<keyof typeof readinessLabels, boolean> & { ready: boolean };
export type MarData = {
  closed: boolean; can_mar: boolean; can_schedule: boolean; operate: boolean; can_transfer: boolean;
  slots: Dose[] | null; schedulable_orders: (Medication & { id: string })[] | null; readiness: Readiness | null;
  reconciliation_items: ReconciliationOrder[] | null; hidden_medications: boolean; escalations: Escalation[] | null;
};

export function ReadinessChecklist({ value }: { value: Readiness }) {
  const blockers = Object.entries(readinessLabels).filter(([key]) => value[key as keyof Readiness]);
  return value.ready ? <Banner>Discharge checks complete. Review disposition and release the bed from inpatient operations.</Banner>
    : <ul className="list-disc space-y-1 pl-5 text-sm font-medium text-warn">
      {blockers.map(([key, label]) => <li key={key}>{label}</li>)}
    </ul>;
}

function DoseFields({ stay, slot }: { stay: WorkstationStay; slot: Dose }) {
  return <><input type="hidden" name="stayId" value={stay.id} /><input type="hidden" name="slotId" value={slot.id} /></>;
}

function doseOptions(dose: Dose) {
  const options = ["held"];
  if (dose.due) {
    options.push("refused", "omitted");
    if (!dose.safety_hold && dose.order_current) options.unshift("administered");
  }
  return options;
}

function DoseOutcomeForm({ stay, slot, outcome, previous }: {
  stay: WorkstationStay; slot: Dose; outcome: string; previous?: Outcome;
}) {
  const given = outcome === "administered";
  return <details className="rounded-[var(--radius-sm)] border border-line px-3 pb-2">
    <summary className={disclosure}>{previous ? "Amend to" : "Record"} {outcome}</summary>
    <ClinicalForm action={recordDose} requestId={crypto.randomUUID()}>
      <DoseFields stay={stay} slot={slot} />
      <input type="hidden" name="outcome" value={outcome} />
      {previous && <input type="hidden" name="overrideOf" value={previous.id} />}
      {given && <fieldset className="grid gap-2 rounded-[var(--radius-sm)] border border-line p-3">
        <legend className="px-1 font-semibold text-ink">Verify the five rights</legend>
        <Confirmation name="patient">Right patient. Match two patient identifiers to {stay.patient_app_id}.</Confirmation>
        <Confirmation name="product">Right medication. Match the dispensed product to {slot.product}.</Confirmation>
        <Confirmation name="checkDose">Right dose. Verify {slot.dose_quantity} {slot.dose_unit}.</Confirmation>
        <Confirmation name="checkRoute">Right route. Verify {slot.route}.</Confirmation>
        <Confirmation name="time">Right time. Verify the dose is due at {writeDateTime(slot.scheduled_for)}.</Confirmation>
      </fieldset>}
      {given && <div className="grid gap-3 sm:grid-cols-3">
        <label className={field}>Actual dose<input name="dose" className={control} type="number" min="0" step="any" required /></label>
        <TextField name="unit" label="Dose unit" initial={slot.dose_unit} maximum={40} />
        <TextField name="route" label="Route given" initial={slot.route} maximum={80} />
      </div>}
      {(!given || previous) && <TextField name="reason" label={previous ? "Reason for amendment" : "Reason for this outcome"} multiline />}
      <button type="submit" className={given ? primary : secondary}>Save {outcome} outcome</button>
    </ClinicalForm>
  </details>;
}

function DoseCard({ stay, dose, data }: { stay: WorkstationStay; dose: Dose; data: MarData }) {
  const latest = dose.outcomes[0];
  const amend = data.can_schedule && latest && latest.outcome !== "administered" && !latest.self;
  const editable = !data.closed && !dose.cancelled;
  return <article className={frame}>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="break-words font-semibold text-ink">{dose.product}</h3>
      <span className="text-sm font-semibold text-ink-2">{dose.cancelled ? "Schedule cancelled" : latest ? outcomeLabel(latest.outcome) : dose.due ? "Due" : "Scheduled"}</span>
    </div>
    <p className="break-words text-sm text-ink-2">{dose.dose_quantity} {dose.dose_unit} · {dose.route} · {writeDateTime(dose.scheduled_for)}</p>
    {dose.safety_hold && <p className="font-semibold text-danger">Medication safety hold</p>}
    {!dose.order_current && <p className="font-semibold text-warn">Order changed or inactive</p>}
    {dose.outcomes.length > 0 && <ul className="space-y-2 text-sm text-ink-2" aria-label="Dose outcome history">
      {dose.outcomes.map((record, index) => <li key={record.id} className="break-words">
        <span className="font-semibold">{outcomeLabel(record.outcome)}</span> · {writeDateTime(record.recorded_at)}{index > 0 && " · Amended"}
        {record.dose_given !== null && ` · ${record.dose_given} ${record.dose_unit} · ${record.route}`}
        {record.reason && <p className="whitespace-pre-wrap">{record.reason}</p>}
      </li>)}
    </ul>}
    {editable && (!latest || amend) && <div className="grid gap-2">
      {doseOptions(dose).filter(outcome => !amend || outcome !== latest.outcome).map(outcome => <DoseOutcomeForm key={outcome} stay={stay} slot={dose} outcome={outcome} previous={amend ? latest : undefined} />)}
      {data.can_schedule && !latest && <details className="rounded-[var(--radius-sm)] border border-line px-3 pb-2">
        <summary className={disclosure}>Cancel scheduled dose</summary>
        <ClinicalForm action={cancelDose} requestId={crypto.randomUUID()}>
          <DoseFields stay={stay} slot={dose} />
          <button type="submit" className={secondary}>Confirm cancellation</button>
        </ClinicalForm>
      </details>}
    </div>}
  </article>;
}

export function MarPanel({ stay, data }: { stay: WorkstationStay; data: MarData }) {
  return <SectionCard title="Medication administration record">
    {data.can_schedule && !data.closed && <details className={frame}>
      <summary className={disclosure}>Schedule a dose from an inpatient order</summary>
      {!data.schedulable_orders?.length ? <p className="text-sm text-ink-2">There are no active orders with a structured dose, unit and route for this stay.</p> :
        <ClinicalForm action={scheduleDose} requestId={crypto.randomUUID()}>
          <input type="hidden" name="stayId" value={stay.id} />
          <label className={field}>Inpatient medication order
            <select name="order" required className={control} defaultValue="">
              <option value="">Select an order</option>
              {data.schedulable_orders.map(item => <option key={item.id} value={item.id}>
                {item.display} · {item.dose_quantity} {item.dose_unit} · {item.route} · {item.frequency ?? "Frequency not recorded"}
              </option>)}
            </select>
          </label>
          <label className={field}>Scheduled time (PKT)<input name="scheduledFor" className={control} type="datetime-local" required /></label>
          <button className={primary} type="submit">Schedule dose</button>
        </ClinicalForm>}
    </details>}
    {!!data.slots?.length ? <div className="grid gap-3 pt-3 xl:grid-cols-2">
      {data.slots.map(dose => <DoseCard key={dose.id} stay={stay} dose={dose} data={data} />)}
    </div> : <p className="pt-3 text-sm text-ink-2">No doses are scheduled for this stay.</p>}
  </SectionCard>;
}

export function ReconciliationPanel({ stay, data }: { stay: WorkstationStay; data: MarData }) {
  const items = data.reconciliation_items ?? [];
  return <SectionCard title="Discharge medication reconciliation">
    {data.readiness && <ReadinessChecklist value={data.readiness} />}
    {data.hidden_medications && <Banner tone="warn">A sealed medication record needs authorized review before you can submit.</Banner>}
    {!data.closed && !data.hidden_medications && <details className="mt-3">
      <summary className={disclosure}>Review medication history and sign</summary>
      <ClinicalForm action={reconcileMedications} requestId={crypto.randomUUID()}>
        <input type="hidden" name="stayId" value={stay.id} />
        {!items.length && <p className="text-sm text-ink-2">No eligible medication orders are recorded in this hospital’s chart for this stay.</p>}
        {items.map(item => <fieldset key={item.order_id} className={`grid gap-3 ${frame}`}>
          <legend className="max-w-full break-words px-1 font-semibold text-ink">{item.display ?? "Medication order"}</legend>
          <p className="text-sm text-ink-2">{item.source === "inpatient" ? "Inpatient" : "Pre-admission"} · {item.status}
            {item.dose_quantity !== null && ` · ${item.dose_quantity} ${item.dose_unit ?? ""}`}{item.route && ` · ${item.route}`}{item.frequency && ` · ${item.frequency}`}
          </p>
          <label className={field}>Discharge decision
            <select className={control} name={`decision-${item.order_id}`} required defaultValue={item.previous?.action ?? ""}>
              <option value="">Select a decision</option>
              <option value="continue">Continue</option><option value="modify">Modify</option><option value="stop">Stop</option>
              {item.source === "inpatient" && <option value="new">New at discharge</option>}
            </select>
          </label>
          <TextField name={`rationale-${item.order_id}`} label="Clinical rationale and discharge instructions" initial={item.previous?.rationale} multiline />
        </fieldset>)}
        <Confirmation name="reviewed">I reviewed the patient’s medication history, including medicines from outside this hospital, and verified the discharge regimen.</Confirmation>
        <button className={primary} type="submit">Sign medication reconciliation</button>
      </ClinicalForm>
    </details>}
  </SectionCard>;
}
