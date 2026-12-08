import { formatTimestamp } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { FLAG_LABELS, ResultFlag } from "@/components/ui/result-flag";
import { PasswordInput } from "@/components/ui/password-input";
import { QueueViewLinks } from "@/components/queue-view-links";
import {
  controlClass, fieldClass, labConfirmations, labRefusal, outlineButtonClass, primaryButtonClass, rejectionReasons,
  specimenStates,
} from "@/components/lab/copy";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { changeLabRecord } from "./actions";

export const instant = false;

type Specimen = {
  id: string; service_request_id: string; order: string | null; accession_barcode: string; specimen_type: string;
  collected_at: string; status: string; rejection_reason: string | null; replaces_specimen_id: string | null;
  replaced_by_specimen_id: string | null; accessioned_at: string;
};
type Specimens = { ok: true; specimens: Specimen[]; open_orders: { id: string; order: string | null; priority: string | null; accepted_at: string | null }[] };
type ReportRow = { id: string; order: string | null; status: string; issued_at: string | null; patient_ref: string | null; amendment_count: number; validation_status: string };
type Observation = { id: string; display: string | null; value_type: string; value_quantity: number | null; value_string: string | null; unit: string | null; interpretation: string | null; status: string };
type Amendment = {
  id: string; seq: number; prior_status: string; new_status: string; amended_at: string; reason: string | null;
  changes: { observation_id: string; display: string | null; unit: string | null; prior_value: string | null; new_value: string | null; prior_interpretation: string | null; new_interpretation: string | null }[] | null; critical: boolean; signature_digest: string;
};
type Lineage = {
  ok: true; can_amend: boolean; reports: ReportRow[];
  detail: { id: string; status: string; order: string | null; observations: Observation[]; amendments: Amendment[]; attestation: { attested_at: string; signature_digest: string } | null } | null;
};
type Charges = {
  ok: true; posted_totals: Record<string, number>;
  charges: { id: string; accession_barcode: string; order: string | null; partner: string | null; amount: number; currency: string; status: string; posted_at: string }[];
  billable: { specimen_id: string; accession_barcode: string; order: string | null; completed_at: string }[];
};

const reportStatus: Record<string, string> = { final: "Final", amended: "Amended", corrected: "Corrected" };

function stamp(value: string | null) {
  return value ? formatTimestamp(value) : "Not recorded";
}

function short(id: string) {
  return <span className="font-mono">{id.slice(0, 8)}</span>;
}

function observedValue(o: Observation) {
  return o.value_type === "quantity" ? `${o.value_quantity ?? "—"} ${o.unit ?? ""}`.trim() : o.value_string ?? "—";
}

function changeValue(value: string | null, unit: string | null, flag: string | null) {
  const label = flag ? FLAG_LABELS[flag.toUpperCase()] ?? flag : null;
  return `${value ?? "—"}${unit ? ` ${unit}` : ""}${label ? ` (${label.toLowerCase()})` : ""}`;
}

export default async function LabAmendmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string; report?: string; critical?: string }>;
}) {
  const { saved, err, report, critical } = await searchParams;
  const reportId = report && /^[0-9a-f-]{36}$/i.test(report) ? report : null;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const [specimenResult, lineageResult, chargeResult] = facility ? await Promise.all([
    supabase.rpc("api_list_lab_specimens", { p_facility_id: facility.id }),
    supabase.rpc("api_list_lab_report_lineage", { p_facility_id: facility.id, p_diagnostic_report_id: reportId }),
    supabase.rpc("api_list_lab_accession_charges", { p_facility_id: facility.id }),
  ]) : [null, null, null];
  const specimens = specimenResult?.data as Specimens | undefined;
  const lineage = lineageResult?.data as Lineage | undefined;
  const charges = chargeResult?.error ? undefined : (chargeResult?.data as Charges | undefined);
  const ready = Boolean(facility && specimens?.ok && !specimenResult?.error);
  const detail = lineage?.detail ?? null;
  const barcodeOf = (id: string) => specimens?.specimens.find((s) => s.id === id)?.accession_barcode ?? short(id);
  const awaitingRecollect = (orderId: string) =>
    specimens?.specimens.filter((s) => s.service_request_id === orderId && s.status === "recollect_requested" && !s.replaced_by_specimen_id) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader kicker="Laboratory" title="Specimens, amendments and billing" subtitle={facility?.name}
        backHref="/lab" backLabel="Back to lab orders" />
      <QueueViewLinks label="Lab governance" views={[
        { href: "/lab", label: "Lab orders", selected: false },
        { href: "/lab/catalog", label: "Analyzer policy", selected: false },
        { href: "/lab/amendments", label: "Specimens and amendments", selected: true },
      ]} />
      {saved && Object.hasOwn(labConfirmations, saved) && <Banner>{labConfirmations[saved]}</Banner>}
      {saved === "amend" && critical === "1" && (
        <Banner tone="warn">The amended result is critical. A critical-result alert was raised and must be acknowledged by the ordering team.</Banner>
      )}
      {err && <Banner tone="danger">{labRefusal(err)}</Banner>}
      {!ready || !specimens || !facility ? (
        <Banner tone="warn">Choose a laboratory where you hold a lab role to manage specimens.</Banner>
      ) : (
        <>
          <SectionCard title="Accession specimens" titleId="accession"
            description="Each barcode is unique at this lab. A recollected specimen must name the rejected specimen it replaces.">
            {specimens.open_orders.length === 0 ? <p className="text-sm text-ink-3">No open lab orders are waiting for a specimen.</p> : (
              <ul className="divide-y divide-line">
                {specimens.open_orders.map((order) => {
                  const replaceable = awaitingRecollect(order.id);
                  return (
                    <li key={order.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                      <p className="text-sm text-ink"><span className="font-semibold">{order.order ?? "Lab order"}</span> · Order {short(order.id)}{order.priority && order.priority !== "routine" ? ` · ${order.priority === "stat" ? "STAT" : order.priority === "asap" ? "ASAP" : "Urgent"}` : ""}</p>
                      <form action={changeLabRecord.bind(null, facility.id, "accession")} className="grid gap-3 sm:grid-cols-5 sm:items-end">
                        <input type="hidden" name="order" value={order.id} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={fieldClass}>Barcode
                          <input name="barcode" required pattern="[A-Za-z0-9][A-Za-z0-9._\-]{3,63}" className={`${controlClass} font-mono`} autoComplete="off" />
                        </label>
                        <label className={fieldClass}>Specimen type
                          <input name="specimen" required minLength={2} maxLength={80} className={controlClass} autoComplete="off" />
                        </label>
                        <label className={fieldClass}>Collected at
                          <input name="collected" type="datetime-local" required className={controlClass} />
                        </label>
                        <label className={fieldClass}>Replaces
                          <select name="replaces" defaultValue="" className={controlClass}>
                            <option value="">New collection</option>
                            {replaceable.map((s) => <option key={s.id} value={s.id}>Recollect of {s.accession_barcode}</option>)}
                          </select>
                        </label>
                        <SubmitButton className={outlineButtonClass}>Accession</SubmitButton>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Specimen log" titleId="specimens" description="Rejections are coded and the ordering clinician is notified.">
            {specimens.specimens.length === 0 ? <p className="text-sm text-ink-3">No specimens accessioned yet.</p> : (
              <ul className="divide-y divide-line">
                {specimens.specimens.map((s) => (
                  <li key={s.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <p className="text-sm text-ink">
                      <span className="font-mono font-semibold">{s.accession_barcode}</span> · {s.order ?? "Lab order"} · {s.specimen_type} · {specimenStates[s.status] ?? s.status}
                      {s.rejection_reason && ` (${rejectionReasons[s.rejection_reason] ?? s.rejection_reason})`}
                      {s.replaces_specimen_id && <> · replaces <span className="font-mono">{barcodeOf(s.replaces_specimen_id)}</span></>}
                      {s.replaced_by_specimen_id && <> · replaced by <span className="font-mono">{barcodeOf(s.replaced_by_specimen_id)}</span></>}
                      {" "}· <span className="whitespace-nowrap tabular-nums text-ink-3">collected {stamp(s.collected_at)}</span>
                    </p>
                    {s.status === "accessioned" && (
                      <form action={changeLabRecord.bind(null, facility.id, "reject")} className="grid gap-3 sm:grid-cols-4 sm:items-end">
                        <input type="hidden" name="specimen" value={s.id} />
                        <label className={fieldClass}>Rejection reason
                          <select name="reason" required defaultValue="" className={controlClass}>
                            <option value="" disabled>Choose a reason</option>
                            {Object.entries(rejectionReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                          </select>
                        </label>
                        <label className={fieldClass}>Note (optional)
                          <input name="note" maxLength={600} className={controlClass} autoComplete="off" />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-ink-2">
                          <input type="checkbox" name="recollect" defaultChecked className="h-4 w-4" /> Request recollection
                        </label>
                        <SubmitButton className={outlineButtonClass}>Reject specimen</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Released reports" titleId="reports"
            description="Released results are never overwritten. Every amendment or correction is a signed, numbered entry in the report's lineage.">
            {lineageResult?.error || !lineage?.ok ? <Banner tone="danger">{labRefusal(lineageResult?.error?.message) ?? "Report lineage is unavailable."}</Banner>
              : lineage.reports.length === 0 ? <p className="text-sm text-ink-3">No released reports at this lab.</p> : (
              <ul className="divide-y divide-line text-sm">
                {lineage.reports.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {row.order ?? "Lab report"} · {reportStatus[row.status] ?? row.status} · Patient <span className="font-mono">{row.patient_ref ?? "not linked"}</span>
                      {" "}· <span className="tabular-nums">{row.amendment_count}</span> {row.amendment_count === 1 ? "amendment" : "amendments"}
                      {row.validation_status === "originating_lab_validated" && " · Originating lab attested"}
                    </span>
                    <Link href={`/lab/amendments?report=${row.id}#lineage`} aria-current={row.id === reportId ? "true" : undefined}
                      className="font-semibold text-accent underline-offset-2 hover:underline">
                      {row.id === reportId ? "Open below" : "Open lineage"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {detail && lineage && (
            <SectionCard title={`Report lineage: ${detail.order ?? "Lab report"}`} titleId="lineage"
              description={`Current status: ${reportStatus[detail.status] ?? detail.status}.`}>
              <div className="space-y-5">
                <ul className="divide-y divide-line text-sm">
                  {detail.observations.map((o) => (
                    <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{o.display ?? "Result"}</span>
                      <span className="tabular-nums">{observedValue(o)}{o.interpretation && <span className="ml-2"><ResultFlag flag={o.interpretation} /></span>}</span>
                    </li>
                  ))}
                </ul>

                <div>
                  <h3 className="text-sm font-semibold text-ink">Amendment history</h3>
                  {detail.amendments.length === 0 ? <p className="mt-1 text-sm text-ink-3">The released result has not been amended.</p> : (
                    <ol className="mt-2 space-y-3 text-sm">
                      {detail.amendments.map((a) => (
                        <li key={a.id} className="rounded-[var(--radius-sm)] border border-line p-3">
                          <p className="font-semibold text-ink">#{a.seq} · {reportStatus[a.prior_status] ?? a.prior_status} to {reportStatus[a.new_status] ?? a.new_status} · <span className="tabular-nums">{stamp(a.amended_at)}</span>{a.critical && " · Critical"}</p>
                          {a.reason && <p className="mt-1 text-ink-2">{a.reason}</p>}
                          {a.changes && (
                            <ul className="mt-1 text-ink-3">
                              {a.changes.map((c) => (
                                <li key={c.observation_id} className="tabular-nums">{c.display ?? "Result"}: {changeValue(c.prior_value, c.unit, c.prior_interpretation)} to {changeValue(c.new_value, c.unit, c.new_interpretation)}</li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-1 break-all font-mono text-xs text-ink-3">Signature {a.signature_digest}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {lineage.can_amend && detail.observations.some((o) => o.value_type === "quantity" || o.value_type === "string") && (
                  <form action={changeLabRecord.bind(null, facility.id, "amend")} className="space-y-3 border-t border-line pt-4">
                    <h3 className="text-sm font-semibold text-ink">Sign an amendment</h3>
                    <input type="hidden" name="report" value={detail.id} />
                    <input type="hidden" name="request" value={randomUUID()} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      {detail.observations.filter((o) => o.value_type === "quantity" || o.value_type === "string").map((o) => (
                        <label key={o.id} className={fieldClass}>
                          {o.display ?? "Result"} (now {observedValue(o)})
                          {o.value_type === "quantity"
                            ? <input name={`q:${o.id}`} type="number" step="any" className={`${controlClass} tabular-nums`} placeholder="Leave blank to keep" />
                            : <input name={`s:${o.id}`} maxLength={2000} className={controlClass} placeholder="Leave blank to keep" />}
                        </label>
                      ))}
                    </div>
                    <fieldset className="flex flex-wrap gap-4 text-sm text-ink-2">
                      <legend className="sr-only">Kind of change</legend>
                      <label className="flex items-center gap-2"><input type="radio" name="kind" value="corrected" defaultChecked className="h-4 w-4" /> Correction of an error</label>
                      <label className="flex items-center gap-2"><input type="radio" name="kind" value="amended" className="h-4 w-4" /> Amendment with new information</label>
                    </fieldset>
                    <label className={fieldClass}>Reason
                      <textarea name="reason" required minLength={10} maxLength={2000} rows={2} className={controlClass} />
                    </label>
                    <label className={`${fieldClass} sm:max-w-xs`}>Your password to sign
                      <PasswordInput name="password" required autoComplete="current-password" className={controlClass} />
                    </label>
                    <SubmitButton className={primaryButtonClass}>Sign and release amendment</SubmitButton>
                  </form>
                )}

                <div className="border-t border-line pt-4">
                  <h3 className="text-sm font-semibold text-ink">Originating-lab attestation</h3>
                  {detail.attestation ? (
                    <p className="mt-1 text-sm text-ink-2">
                      Validated by the originating lab on <span className="tabular-nums">{stamp(detail.attestation.attested_at)}</span>.{" "}
                      <span className="break-all font-mono text-xs text-ink-3">Signature {detail.attestation.signature_digest}</span>
                    </p>
                  ) : lineage.can_amend ? (
                    <form action={changeLabRecord.bind(null, facility.id, "attest")} className="mt-2 space-y-3">
                      <p className="text-sm text-ink-3">For reports released before signed amendments existed, record that this lab validated the result as released.</p>
                      <input type="hidden" name="report" value={detail.id} />
                      <input type="hidden" name="request" value={randomUUID()} />
                      <label className={fieldClass}>Attestation
                        <textarea name="attestation" required minLength={20} maxLength={2000} rows={2} className={controlClass} />
                      </label>
                      <label className={`${fieldClass} sm:max-w-xs`}>Your password to sign
                        <PasswordInput name="password" required autoComplete="current-password" className={controlClass} />
                      </label>
                      <SubmitButton className={outlineButtonClass}>Record attestation</SubmitButton>
                    </form>
                  ) : <p className="mt-1 text-sm text-ink-3">Not attested.</p>}
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard title="Accession billing" titleId="billing"
            description="One charge per accession. Charges are reversed or rejected, never edited or deleted.">
            {!charges ? <p className="text-sm text-ink-3">Accession billing is managed by lab administrators.</p> : (
              <div className="space-y-4">
                <p className="text-sm text-ink-2">
                  Posted totals:{" "}
                  {Object.keys(charges.posted_totals).length === 0 ? "none"
                    : Object.entries(charges.posted_totals).map(([cur, total]) => (
                        <span key={cur} className="mr-3 tabular-nums">{cur} {Number(total).toFixed(2)}</span>
                      ))}
                </p>
                {charges.billable.length > 0 && (
                  <ul className="divide-y divide-line">
                    {charges.billable.map((b) => (
                      <li key={b.specimen_id} className="py-3">
                        <form action={changeLabRecord.bind(null, facility.id, "charge")} className="grid gap-3 sm:grid-cols-4 sm:items-end">
                          <input type="hidden" name="specimen" value={b.specimen_id} />
                          <input type="hidden" name="request" value={randomUUID()} />
                          <input type="hidden" name="currency" value="PKR" />
                          <p className="text-sm text-ink sm:col-span-2"><span className="font-mono">{b.accession_barcode}</span> · {b.order ?? "Lab order"} · completed {stamp(b.completed_at)}</p>
                          <label className={fieldClass}>Amount (PKR)
                            <input name="amount" type="number" required min="0.01" max="99999999" step="0.01" className={`${controlClass} tabular-nums`} />
                          </label>
                          <SubmitButton className={outlineButtonClass}>Post charge</SubmitButton>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
                {charges.charges.length === 0 ? <p className="text-sm text-ink-3">No accession charges posted.</p> : (
                  <ul className="divide-y divide-line border-t border-line text-sm">
                    {charges.charges.map((c) => (
                      <li key={c.id} className="space-y-2 py-3">
                        <p className="flex flex-wrap justify-between gap-2">
                          <span><span className="font-mono">{c.accession_barcode}</span> · {c.order ?? "Lab order"}{c.partner ? ` · billed to ${c.partner}` : ""} · {c.status}</span>
                          <span className="tabular-nums text-ink-3">{c.currency} {Number(c.amount).toFixed(2)} · {stamp(c.posted_at)}</span>
                        </p>
                        {c.status === "posted" && (
                          <form action={changeLabRecord.bind(null, facility.id, "charge_status")} className="grid gap-3 sm:grid-cols-4 sm:items-end">
                            <input type="hidden" name="charge" value={c.id} />
                            <label className={fieldClass}>Change to
                              <select name="status" defaultValue="reversed" className={controlClass}>
                                <option value="reversed">Reversed</option>
                                <option value="rejected">Rejected by payer</option>
                              </select>
                            </label>
                            <label className={`${fieldClass} sm:col-span-2`}>Reason
                              <input name="reason" required minLength={5} maxLength={600} className={controlClass} autoComplete="off" />
                            </label>
                            <SubmitButton className={outlineButtonClass}>Update charge</SubmitButton>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
