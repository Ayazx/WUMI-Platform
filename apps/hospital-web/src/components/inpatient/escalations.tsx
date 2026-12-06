import { escalation } from "@/app/(shell)/operations/inpatient/ed/actions";
import { type Escalation, writeDateTime } from "@/app/(shell)/operations/inpatient/workstation";
import { ClinicalForm } from "./clinical-form";
import { control, disclosure, field, frame, primary, secondary, TextField } from "./workstation-ui";

const statuses = {
  requested: "Consult requested", accepted: "Accepted", no_service_available: "No service available",
  departed: "Departed", cancelled: "Cancelled",
};

export function Escalations({ target, items, open }: {
  target: { stayId: string } | { caseId: string }; items: Escalation[]; open: boolean;
}) {
  const [fieldName, fieldValue] = "stayId" in target ? ["stayId", target.stayId] : ["caseId", target.caseId];
  return <section aria-label="Deterioration and transfer" className="space-y-3">
    {open && <details className={frame}>
      <summary className={disclosure}>Request specialty review or transfer</summary>
      <ClinicalForm action={escalation} requestId={crypto.randomUUID()}>
        <input type="hidden" name={fieldName} value={fieldValue} />
        <input type="hidden" name="status" value="requested" />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>Deterioration trigger
            <select name="trigger" className={control} defaultValue="clinician_concern">
              <option value="clinician_concern">Clinician concern</option><option>NEWS2</option><option>PEWS</option>
            </select>
          </label>
          <label className={field}>Calculated score, if NEWS2 or PEWS
            <input name="score" type="number" step="1" min="0" max="99" className={control} />
          </label>
        </div>
        <TextField name="specialty" label="Requested specialty or service" maximum={120} />
        <TextField name="concern" label="Clinical concern and actions taken" multiline />
        <button className={primary} type="submit">Record consult request</button>
      </ClinicalForm>
    </details>}
    {items.map(item => <article key={item.id} className={frame}>
      <p className="break-words text-sm font-semibold text-ink">{item.specialty} · {statuses[item.status]}</p>
      <p className="text-sm text-ink-2">{item.trigger === "clinician_concern" ? "Clinician concern" : `${item.trigger} ${item.score}`} · {writeDateTime(item.updated_at)}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-ink">{item.concern}</p>
      {item.accepting_facility && <p className="break-words text-sm text-ink-2">Accepting service: {item.accepting_facility} · {item.accepting_clinician}</p>}
      {item.fallback && <p className="whitespace-pre-wrap break-words text-sm text-warn">Fallback care plan: {item.fallback}</p>}
      {open && ["requested", "accepted"].includes(item.status) && <div className="grid gap-2">
        {(item.status === "requested" ? ["accepted", "no_service_available", "cancelled"] : ["departed", "no_service_available", "cancelled"]).map(status =>
          <details key={status} className="rounded-[var(--radius-sm)] border border-line px-3">
            <summary className={disclosure}>{{
              accepted: "Record acceptance", no_service_available: "Record unavailable service",
              departed: "Record departure", cancelled: "Cancel request",
            }[status]}</summary>
            <div className="pb-3">
              <ClinicalForm action={escalation} requestId={crypto.randomUUID()}>
                <input type="hidden" name={fieldName} value={fieldValue} />
                <input type="hidden" name="escalationId" value={item.id} />
                <input type="hidden" name="version" value={item.version} />
                <input type="hidden" name="status" value={status} />
                {status === "accepted" && <>
                  <TextField name="acceptingFacility" label="Accepting facility or service" maximum={160} />
                  <TextField name="acceptingClinician" label="Accepting clinician" maximum={160} />
                </>}
                {status === "no_service_available" && <TextField name="fallback" label="Fallback protocol and responsible team" multiline />}
                <button className={secondary} type="submit">Save {statuses[status as keyof typeof statuses].toLowerCase()}</button>
              </ClinicalForm>
            </div>
          </details>
        )}
      </div>}
    </article>)}
  </section>;
}
