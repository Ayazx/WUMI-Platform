import Link from "next/link";
import {
  CheckCircle2,
  Pill,
  ShieldAlert,
} from "lucide-react";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { InboxRefresh } from "@/components/inbox-refresh";
import type { PrescriptionRefillItem } from "@/components/patient/patient-refills-and-adherence";
import { RefillRequestsPanel } from "@/components/refill-requests-panel";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { WaveTenLinks } from "@/components/command-palette";
import { QueueViewLinks } from "@/components/queue-view-links";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  acceptPrescription,
  declinePrescription,
  dispensePrescription,
  manageOperationalHold,
  reviewPrescriptionRefill,
} from "./actions";
import { DispenseForm, type DispensableLot } from "./dispense-form";
import { readDispenseDraft, readMedicationSafety, type DispenseDraft, reasonOptions, type MedicationFinding, type MedicationSafety } from "@/lib/pharmacy-ack.mjs";

export const instant = false;

type Row = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  authored_on: string;
  patient_app_id: string;
  pharmacy_display_category: string | null;
};

type ClaimedPrescription = {
  id: string;
  patient_app_id: string;
  medication_code_display: string | null;
  dispense_quantity: number | null;
  dispense_unit: string | null;
  dispense_count: number;
};

/**
 * Labels for coded reasons (D6-44). The allowed codes PER FINDING KIND live in
 * `lib/pharmacy-ack.mjs`, mirrored from the Flutter pharmacist screen and validated server-side.
 */
const REASONS: Record<string, string> = {
  prescriber_reviewed: "Prescriber reviewed this combination",
  acted_on_guidance: "Acted on the guidance above",
  benefit_outweighs_risk: "Benefit outweighs the risk for this patient",
  patient_counselled: "Patient counselled on the risk",
  product_identity_confirmed_pack: "Product identity confirmed from the pack",
  product_confirmed_prescriber: "Product confirmed with the prescriber",
};

function FindingList({ findings, requestId }: { findings: MedicationFinding[]; requestId?: string }) {
  const formId = requestId ? `dispense-${requestId}` : undefined;
  return (
    <ul className="mt-3 divide-y divide-line">
      {findings.map((finding) => {
        const pair = finding.b ? `${finding.a} + ${finding.b}` : finding.a;
        const selectId = `ack-${requestId}-${finding.finding_id}`;
        return (
          <li key={finding.finding_id} className="min-w-0 space-y-2 py-3 first:pt-0 last:pb-0">
            <p className="break-words font-semibold text-ink">{pair}</p>
            {finding.reason && <p className="break-words text-sm text-ink-2">{finding.reason}</p>}
            {finding.action && <p className="break-words text-sm text-ink"><strong>Recommended action</strong> · {finding.action}</p>}
            {formId && <div>
              <label htmlFor={selectId} className="block text-sm font-semibold text-ink">Override reason for {pair}</label>
              <select id={selectId} form={formId} name={`ack:${finding.finding_id}`} required defaultValue=""
                className="mt-1 w-full max-w-lg rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink">
                <option value="" disabled>Choose a clinical reason</option>
                {reasonOptions(finding.kind).map((code: string) => <option key={code} value={code}>{REASONS[code] ?? code}</option>)}
              </select>
            </div>}
          </li>
        );
      })}
    </ul>
  );
}

const SAFETY_LABELS = {
  ready: "No blocking finding",
  review: "Review required",
  blocked: "Dispensing blocked",
  unavailable: "Safety check unavailable",
  unnamed: "Medicine name unavailable",
  fillUnavailable: "Fill details unavailable",
} as const;

function dispenseState(check: MedicationSafety | null | undefined, name: string | undefined | null, fill: DispenseDraft | null | undefined): keyof typeof SAFETY_LABELS {
  if (!check) return "unavailable";
  if (check.contraindicated.length > 0) return "blocked";
  if (!name?.trim()) return "unnamed";
  if (!fill) return "fillUnavailable";
  return check.major.length > 0 ? "review" : "ready";
}

export default async function PharmacyPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; view?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const requestedPage = Number(sp.page ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && Number.isSafeInteger(requestedPage * 20) ? requestedPage : 1;
  const pageSize = 20;
  const supabase = await createServerSupabase();
  const [{ data, error }, { data: mine }, { data: pollSeconds }, activeFacility] =
    await Promise.all([
      supabase.rpc("api_get_pharmacy_inbox", { p_limit: pageSize + 1, p_offset: (page - 1) * pageSize }),
      supabase.rpc("api_get_pharmacy_prescriptions", {}),
      supabase.rpc("inbox_poll_interval_seconds"),
      selectedFacility(supabase),
    ]);

  const stockAccess = activeFacility ? supabase.rpc("api_has_permission", {
    p_facility_id: activeFacility.id,
    p_permission: "medication_dispense.write",
  }) : Promise.resolve(null);

  const refillRes = activeFacility?.organization_id
    ? await supabase.rpc("api_list_prescription_refills", {
        p_patient_id: null, p_facility_id: activeFacility.organization_id, p_status: null,
      }).then((res) => ({ data: res.data, failed: Boolean(res.error) || !Array.isArray(res.data) }),
        () => ({ data: null, failed: true }))
    : { data: null, failed: false };
  const refillRequests: PrescriptionRefillItem[] = Array.isArray(refillRes.data) ? refillRes.data as PrescriptionRefillItem[] : [];
  const canReviewRefills = activeFacility?.role === "doctor" || activeFacility?.role === "pharmacist";
  const refillsView = Boolean(activeFacility?.organization_id && sp.view === "refills");
  const pollInterval = Number(pollSeconds ?? 30);
  const claimedPage = Array.isArray(mine) ? mine as ClaimedPrescription[] : [];
  const prescriptions = new Map(claimedPage.map((m) => [m.id, m]));
  const inbox = Array.isArray(data) ? data as Row[] : [];
  const rows = inbox.slice(0, pageSize);
  const nextPage = inbox.length > pageSize;
  // The claimed list is sorted by recent work, while the inbox is sorted by priority.
  // Older active claims can fall outside its first page. Resolve only the affected patients.
  if (!refillsView && claimedPage.length === 50) {
    const missing = new Map<string, Set<string>>();
    for (const row of rows) {
      if (!row.accepted || prescriptions.has(row.id)) continue;
      const ids = missing.get(row.patient_app_id) ?? new Set();
      ids.add(row.id);
      missing.set(row.patient_app_id, ids);
    }
    await Promise.all(Array.from(missing, async ([patientAppId, ids]) => {
      const seen = new Set<string>();
      for (let offset = 0; ids.size > 0; offset += 50) {
        const found = await supabase.rpc("api_get_pharmacy_prescriptions", { p_search: patientAppId, p_limit: 50, p_offset: offset });
        if (found.error || !Array.isArray(found.data) || !found.data.length) break;
        const batch = found.data as ClaimedPrescription[];
        if (batch.every((item) => seen.has(item.id))) break;
        for (const item of batch) {
          seen.add(item.id);
          if (item.patient_app_id === patientAppId && ids.delete(item.id)) prescriptions.set(item.id, item);
        }
        if (batch.length < 50) break;
      }
    }));
  }
  const fills = new Map<string, DispenseDraft | null>();
  const lots = new Map<string, DispensableLot[]>();
  const safety = new Map<string, MedicationSafety | null>();
  if (!refillsView) {
    await Promise.all(rows.filter((r) => r.accepted && r.status === "active").map(async (r) => {
      try {
        const prescription = prescriptions.get(r.id);
        if (prescription?.dispense_count === 0) {
          fills.set(r.id, { balance: prescription.dispense_quantity, unit: prescription.dispense_unit });
        } else if (prescription) {
          const result = await supabase.rpc("api_get_dispense_draft", { p_medication_request_id: r.id });
          fills.set(r.id, result.error ? null : readDispenseDraft(result.data, r.id));
        }
        // Stock this claim can be dispensed from; none means the untracked path (Matrix D92).
        if (activeFacility) {
          const lotRes = await supabase.rpc("api_list_dispensable_lots", {
            p_facility_id: activeFacility.organization_id, p_medication_request_id: r.id,
          });
          lots.set(r.id, Array.isArray(lotRes.data) ? lotRes.data as DispensableLot[] : []);
        }
        const check = await supabase.rpc("api_check_medication_safety", { p_medication_request_id: r.id });
        safety.set(r.id, check.error ? null : readMedicationSafety(check.data));
      } catch {
        safety.set(r.id, null);
      }
    }));
  }
  // FB-D32: a pharmacy that keeps lots cannot hand out a medicine it has no lot of; the untracked path
  // (Matrix D92) stays for a pharmacy that has never recorded stock.
  const needsStockCheck = [...lots.values()].some((l) => l.length === 0);
  const inventory = needsStockCheck && activeFacility
    ? (await supabase.rpc("api_get_pharmacy_inventory", { p_facility_id: activeFacility.organization_id })).data as { lots?: unknown[] } | null
    : null;
  const tracksStock = Array.isArray(inventory?.lots) && inventory.lots.length > 0;
  const work = rows.map((row) => {
    const name = row.accepted ? prescriptions.get(row.id)?.medication_code_display : null;
    const fill = fills.get(row.id);
    const check = safety.get(row.id);
    const state = row.accepted && row.status === "active" ? dispenseState(check, name, fill) : null;
    return { row, name, check, state, fill };
  });
  const counts = { ready: 0, review: 0, blocked: 0, unavailable: 0, unnamed: 0, fillUnavailable: 0 };
  for (const item of work) {
    if (item.state) counts[item.state]++;
  }
  const okMessages: Record<string, string> = {
    accepted: "Prescription claimed.", held: "Prescription placed on hold.",
    declined: "Prescription declined.", dispensed: "Prescription dispensed.",
    resumed: "Prescription returned to pharmacy review.",
  };
  const stock = await stockAccess;
  return (
    <div>
      <InboxRefresh intervalSeconds={pollInterval} />
      {activeFacility?.role === "doctor" && refillsView
        ? <PageHeader title="Refill requests" subtitle="Approve or decline your patients' refill requests." backHref="/worklist" backLabel="Back to my clinical work" />
        : <PageHeader title="Pharmacy inbox" subtitle="Claim a prescription, review its safety checks, and confirm the handover." />}
      {!stock?.error && stock?.data === true && <WaveTenLinks destinations={["inventory", "reconciliation"]} />}
      {activeFacility?.organization_id && <QueueViewLinks label="Pharmacy work queues" views={[
        { label: "Prescription queue", href: "/pharmacy", selected: !refillsView, count: error || page > 1 || nextPage ? undefined : rows.length },
        { label: "Refill requests", href: "/pharmacy?view=refills", selected: refillsView, count: refillRes.failed ? undefined : refillRequests.filter((item) => item.status === "requested").length },
      ]} />}
      {sp.err ? <Banner tone="danger">{refusal(sp.err)}</Banner> : sp.ok && <Banner>{okMessages[sp.ok] ?? "Pharmacy update saved."}</Banner>}
      {refillsView && activeFacility?.organization_id ? (
        refillRes.failed ? <Banner tone="danger">Refill requests could not be loaded. Refresh to try again.</Banner>
          : <RefillRequestsPanel facilityId={activeFacility.organization_id} refills={refillRequests}
              canReview={canReviewRefills} onReviewAction={reviewPrescriptionRefill} />
      ) : (
        <SectionCard title="Prescription queue" titleId="pharmacy-queue-heading" noPadding
          description="The medicine name becomes visible after you claim the prescription.">
          {error ? <div className="p-4"><Banner tone="danger">{refusal(error.message)}</Banner></div>
            : work.length === 0 ? <EmptyState icon={<Pill aria-hidden="true" />} title="No prescriptions in this queue"
                description="Prescriptions routed to this pharmacy appear here." />
            : <>
                <div aria-label="Clinical safety posture for this page" className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-4 py-3 text-sm text-ink-2">
                  {(page > 1 || nextPage) && <strong>Page {page}</strong>}
                  <span>{counts.ready} without a blocking finding</span>
                  <span>{counts.review} require review</span>
                  <span>{counts.blocked} blocked by contraindications</span>
                  {(counts.unavailable + counts.unnamed + counts.fillUnavailable > 0) && <span>{counts.unavailable + counts.unnamed + counts.fillUnavailable} awaiting data</span>}
                </div>
                <ul className="divide-y divide-line">
                  {work.map(({ row: r, name, check, state, fill }) => {
                    const formId = `dispense-${r.id}`;
                    return (
                      <li key={r.id} className="min-w-0 space-y-3 p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-ink-3">Patient <span className="font-mono tabular-nums">{r.patient_app_id}</span></p>
                            <h3 className="mt-1 break-words font-semibold text-ink">{r.accepted ? name || "Medicine name unavailable" : "Unclaimed prescription"}</h3>
                            <p className="mt-1 text-sm text-ink-2">
                              {r.pharmacy_display_category && <span>{r.pharmacy_display_category} · </span>}
                              {r.priority.toUpperCase()} priority
                            </p>
                          </div>
                          {!r.accepted ? <form action={acceptPrescription}>
                              <input type="hidden" name="requestId" value={r.id} />
                              <SubmitButton className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">
                                <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> Claim prescription
                              </SubmitButton>
                            </form> : state ? <span className={`rounded border px-2 py-1 text-xs font-semibold ${state === "ready" ? "border-success/40 bg-success-surface text-success" : state === "review" ? "border-warn/40 bg-warn-surface text-warn" : "border-danger/40 bg-danger-surface text-danger"}`}>{SAFETY_LABELS[state]}</span>
                            : <StatusBadge status={r.status} />}
                        </div>
                        {state === "blocked" && check &&
                          <div className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-surface p-4">
                            <p className="inline-flex items-center gap-2 font-semibold text-danger"><ShieldAlert className="h-4 w-4" aria-hidden="true" /> Contraindicated combination</p>
                            <p className="mt-1 text-sm text-ink-2">Contact the prescriber for an alternative. This prescription cannot be dispensed.</p>
                            <FindingList findings={check.contraindicated} />
                          </div>}
                        {(state === "unavailable" || state === "unnamed" || state === "fillUnavailable") &&
                          <p className="rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface p-3 text-sm text-danger">
                            {state === "unnamed" ? "The prescribed medicine could not be identified." : state === "fillUnavailable" ? "The remaining quantity and dispense unit could not be verified." : "The medication safety check could not be verified."} Dispensing is blocked. Refresh the queue to try again.
                          </p>}
                        {check && check.moderate.length > 0 && <div className="rounded-[var(--radius-md)] border border-line-strong bg-sunken p-4">
                          <h4 className="font-semibold text-ink">Moderate interactions</h4>
                          <FindingList findings={check.moderate} />
                        </div>}
                        {check && (state === "ready" || state === "review") && <p className="text-sm text-ink-2">
                          The check covers available Wumi prescriptions and recorded allergies.
                          {!check.medicationsAvailable && " Active medication records were unavailable."}
                          {!check.allergiesAvailable && " Allergy records were unavailable."}
                          {check.excludedRecords > 0 && " Some records were outside the scope of this check."}
                        </p>}
                        {check && fill && (state === "ready" || state === "review") &&
                          <div key={`${check.digest}:${fill.balance}:${fill.unit}`} className="min-w-0 space-y-3">
                            {state === "review" && <div className="rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface p-4">
                              <h4 className="font-semibold text-warn">Review major interactions</h4>
                              <p className="mt-1 text-sm text-ink-2">Choose a reason for each finding, then verify your password before dispensing.</p>
                              <FindingList findings={check.major} requestId={r.id} />
                            </div>}
                            <div className="min-w-0 [&_input]:min-w-0 [&_input]:max-w-full [&_select]:max-w-full">
                              <DispenseForm formId={formId} requestId={r.id} expectedResultDigest={check.digest} balance={fill.balance} dispenseUnit={fill.unit} lots={lots.get(r.id) ?? []}
                                tracksStock={tracksStock} action={dispensePrescription} hasMajorFindings={state === "review"} />
                            </div>
                          </div>}
                        {r.accepted && (r.status === "active" || r.status === "on-hold") && (
                          <details>
                            <summary className="cursor-pointer rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink">
                              {r.status === "on-hold" ? "Resume pharmacy review" : "Hold for stock or another operational issue"}
                            </summary>
                            <form action={manageOperationalHold} className="mt-2 grid gap-2">
                              <input type="hidden" name="requestId" value={r.id} />
                              <input type="hidden" name="holdAction" value={r.status === "on-hold" ? "resume" : "hold"} />
                              <label className="grid gap-1 text-sm text-ink-2">
                                {r.status === "on-hold" ? "How was the operational issue resolved?" : "Reason for the operational hold"}
                                <input name="reason" required minLength={5} maxLength={600} className="min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-ink" />
                              </label>
                              <SubmitButton className="w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink">
                                {r.status === "on-hold" ? "Return to review" : "Confirm hold"}
                              </SubmitButton>
                            </form>
                          </details>
                        )}
                        {r.accepted && r.status === "active" && <div className="flex flex-wrap items-start gap-3">
                          <details>
                            <summary className="cursor-pointer rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm text-danger">Decline prescription</summary>
                            <form action={declinePrescription} className="mt-2 grid gap-2">
                              <input type="hidden" name="requestId" value={r.id} />
                              <label className="grid gap-1 text-sm text-ink-2">Reason for declining (at least 10 characters)
                                <input name="reason" required minLength={10} className="min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-ink" />
                              </label>
                              <SubmitButton className="w-fit rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3 py-2 text-sm text-danger">Confirm decline</SubmitButton>
                            </form>
                          </details>
                        </div>}
                      </li>
                    );
                  })}
                </ul>
              </>}
          {!error && (page > 1 || nextPage) && <nav aria-label="Prescription queue pages" className="flex gap-4 border-t border-line p-4 text-sm text-accent-ink">
            {page > 1 && <Link href={`/pharmacy?page=${page - 1}`}>Previous prescriptions</Link>}
            {nextPage && <Link href={`/pharmacy?page=${page + 1}`}>More prescriptions</Link>}
          </nav>}
        </SectionCard>
      )}
    </div>
  );
}
