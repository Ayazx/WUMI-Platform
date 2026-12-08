import { acknowledgeHandover, sendHandover } from "@/app/(shell)/operations/inpatient/handover/actions";
import { sbarFields, writeDateTime } from "@/app/(shell)/operations/inpatient/workstation";
import { ClinicalForm } from "./clinical-form";
import { Confirmation, control, disclosure, field, frame, primary, secondary, TextField } from "./workstation-ui";

type Nurse = { id: string; name: string | null };
type Handover = {
  id: string; status: "pending_ack" | "acknowledged" | "disputed"; shift_label: string;
  signed_at: string; acknowledged_at: string | null; incoming: boolean; outgoing: boolean;
  incoming_id: string | null; incoming_name: string | null; outgoing_name: string | null; superseded: boolean;
  dispute: string | null; sbar: Record<(typeof sbarFields)[number][0], string>;
};
export type HandoverData = { nurses: Nurse[]; closed: boolean; handovers: Handover[] };
const labels = { pending_ack: "Awaiting acknowledgement", acknowledged: "Acknowledged", disputed: "Disputed" };

export function HandoverComposer({ stay, nurses, correction }: { stay: string; nurses: Nurse[]; correction?: Handover }) {
  if (nurses.length === 0) return <p className="text-sm text-ink-2">A second authorized nurse at this hospital is required.</p>;
  return <ClinicalForm action={sendHandover} requestId={crypto.randomUUID()}>
    <input name="stayId" type="hidden" value={stay} />
    {correction && <input name="supersedes" type="hidden" value={correction.id} />}
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField name="shift" label="Shift" maximum={80} initial={correction?.shift_label} />
      <label className={field}>Receiving nurse
        <select name="nurse" className={control} defaultValue={correction?.incoming_id ?? ""} required>
          <option value="">Select a different nurse</option>
          {nurses.map(nurse => <option key={nurse.id} value={nurse.id}>{nurse.name ?? "Nurse"} · {nurse.id.slice(0, 8)}</option>)}
        </select>
      </label>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {sbarFields.map(([key, label]) => <TextField key={key} name={key} label={label} initial={correction?.sbar[key]} multiline maximum={4000} />)}
    </div>
    <button type="submit" className={primary}>{correction ? "Sign and send corrected handover" : "Sign and send handover"}</button>
  </ClinicalForm>;
}

export function HandoverCard({ stay, item, data }: { stay: string; item: Handover; data: HandoverData }) {
  return <article className={frame}>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="break-words font-semibold text-ink">{item.shift_label}</h3>
      <p className="text-sm font-semibold text-ink-2">{item.superseded ? "Replaced by a correction" : labels[item.status]}</p>
    </div>
    <p className="break-words text-sm text-ink-2">
      {item.outgoing ? "You" : item.outgoing_name ?? "Outgoing nurse"} → {item.incoming ? "You" : item.incoming_name ?? "Incoming nurse"} · Signed {writeDateTime(item.signed_at)}
    </p>
    {item.acknowledged_at && <p className="text-sm text-ink-2">{labels[item.status]} {writeDateTime(item.acknowledged_at)}</p>}
    <dl className="grid gap-3 sm:grid-cols-2">
      {sbarFields.map(([key, label]) => <div key={key} className="min-w-0">
        <dt className="text-sm font-semibold text-ink">{label}</dt>
        <dd className="whitespace-pre-wrap break-words text-sm text-ink-2">{item.sbar[key]}</dd>
      </div>)}
    </dl>
    {item.dispute && <p className="whitespace-pre-wrap break-words text-sm font-medium text-warn">Dispute: {item.dispute}</p>}
    {!data.closed && item.incoming && item.status === "pending_ack" && ["acknowledged", "disputed"].map(status =>
      <details key={status} className="rounded-[var(--radius-sm)] border border-line px-3 pb-2">
        <summary className={disclosure}>{status === "acknowledged" ? "Acknowledge handover" : "Dispute handover"}</summary>
        <ClinicalForm action={acknowledgeHandover} requestId={crypto.randomUUID()}>
          <input type="hidden" name="stayId" value={stay} />
          <input type="hidden" name="handoverId" value={item.id} />
          <input type="hidden" name="status" value={status} />
          {status === "disputed" && <TextField name="reason" label="What needs correction?" multiline />}
          <Confirmation name="verify">{status === "acknowledged" ? "I reviewed the SBAR and accept responsibility for the open actions." : "I reviewed the SBAR and am sending the stated concern to the outgoing nurse."}</Confirmation>
          <button className={status === "acknowledged" ? primary : secondary} type="submit">
            {status === "acknowledged" ? "Sign acknowledgement" : "Send dispute"}
          </button>
        </ClinicalForm>
      </details>)}
    {!data.closed && item.outgoing && item.status === "disputed" && !item.superseded && <details>
      <summary className={disclosure}>Correct disputed handover</summary>
      <HandoverComposer stay={stay} nurses={data.nurses} correction={item} />
    </details>}
  </article>;
}
