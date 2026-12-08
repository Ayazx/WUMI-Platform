import styles from "@/components/ui/desk-table.module.css";
import { encounterClassLabel } from "@/lib/encounter-class";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  ClipboardCheck,
  Clock,
  Search,
} from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  ProviderBadgeModal,
  type ProviderBadgeInfo,
} from "@/components/provider-badge-modal";
import { QrCardScanner } from "@/components/qr-card-scanner";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelOrder, reviewReferralResponse, updateReferralStatus } from "./actions";

export const instant = false;

type TodayPatientRow = {
  id: string;
  app_id: string | null;
  given_name: string | null;
  family_name: string | null;
  gender: string | null;
  birth_date: string | null;
  last_seen: string | null;
};

type OpenOrderRow = {
  id: string;
  encounter_id: string | null;
  patient_id: string;
  patient_given_name: string | null;
  patient_family_name: string | null;
  patient_app_id: string | null;
  code_display: string | null;
  priority: string | null;
  status: string | null;
  fulfillment_actor: string | null;
  authored_on: string | null;
};

type DraftEncounterRow = {
  id: string;
  patient_id: string;
  patient_given_name: string | null;
  patient_family_name: string | null;
  patient_app_id: string | null;
  organization_id: string | null;
  class_code: string | null;
  class_display: string | null;
  period_start: string | null;
  status: string | null;
};

type FacilityReferralRow = {
  id: string;
  patient_id: string;
  encounter_id: string | null;
  app_id: string | null;
  full_name: string | null;
  from_facility_id: string;
  from_facility_name: string | null;
  to_facility_id: string | null;
  to_facility_name: string | null;
  referring_clinician_name: string | null;
  target_specialty: string;
  priority: string;
  status: string;
  reason_text: string;
  clinical_notes: string | null;
  response_note: string | null;
  responded_at: string | null;
  can_review_response: boolean;
  withdrawn_by_sender?: boolean;
  response_reviewed_at: string | null;
  review_disposition: string | null;
  created_at: string;
  direction: string;
};

type WorklistPayload = {
  acting_facility_name?: string | null;
  today_patients?: TodayPatientRow[];
  open_orders?: OpenOrderRow[];
  draft_encounters?: DraftEncounterRow[];
  counts?: {
    today_patients?: number;
    open_orders?: number;
    draft_encounters?: number;
  };
};

const fullName = (given: string | null | undefined, family: string | null | undefined) =>
  [given, family].filter(Boolean).join(" ") || "Unnamed patient";

const titleCase = (value: string | null | undefined) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : "—";

const formatTimestamp = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Karachi", // shortcut: one clinic time zone, as in lib/clinic-time.ts
  }).format(parsed);
};

function PriorityBadge({ priority }: { priority: string | null | undefined }) {
  const normalized = (priority ?? "routine").toLowerCase();
  const isStat = normalized === "stat";
  const isUrgent = normalized === "urgent";
  const isAsap = normalized === "asap";
  const style = isStat
    ? "border-danger/40 bg-danger-surface text-danger"
    : isUrgent || isAsap
      ? "border-warn/40 bg-warn-surface text-warn"
      : "border-line-strong bg-surface text-ink-3";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${style}`}
    >
      {isStat || isUrgent ? (
        <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {normalized}
    </span>
  );
}

function parseProviderBadge(raw: unknown): ProviderBadgeInfo | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const token =
    typeof rec.badge_token === "string" && rec.badge_token.trim().length > 0
      ? rec.badge_token.trim()
      : null;
  if (!token) return null;
  return {
    badge_token: token,
    label: typeof rec.label === "string" ? rec.label : null,
    role: typeof rec.role === "string" ? rec.role : null,
    facility_name:
      typeof rec.facility_name === "string" ? rec.facility_name : null,
  };
}

export default async function WorklistPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [sp, supabase] = await Promise.all([searchParams, createServerSupabase()]);
  const facility = await selectedFacility(supabase);
  const [{ data, error }, badgeRes, referralsRes, inpatientAccess, refillRes] = await Promise.all([
    facility
      ? supabase.rpc("api_get_clinician_worklist", {
          p_organization_id: facility.organization_id,
        })
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc("api_get_my_provider_badge"),
    facility
      ? supabase
          .rpc("api_list_referral_review_worklist", {
            p_facility_id: facility.organization_id,
          })
          .then(
            (res) => ({ data: res.data, unavailable: Boolean(res.error) }),
            () => ({ data: null, unavailable: true }),
          )
      : Promise.resolve({ data: null, unavailable: false }),
    facility?.role === "doctor"
      ? supabase.rpc("api_has_permission", {
          p_permission: "inpatient.operate",
          p_facility_id: facility.organization_id,
        })
      : Promise.resolve({ data: false, error: null }),
    // FB-D34: patients' refill requests wait at the prescribing facility; a doctor had no way to find them.
    facility?.role === "doctor"
      ? supabase.rpc("api_list_prescription_refills", { p_facility_id: facility.organization_id, p_status: "requested" })
      : Promise.resolve({ data: null, error: null }),
  ]);
  const refillsWaiting = Array.isArray(refillRes.data) ? refillRes.data.length : 0;

  const providerBadge = !badgeRes.error
    ? parseProviderBadge(badgeRes.data)
    : null;

  const referrals = (
    Array.isArray(referralsRes.data) ? referralsRes.data : []
  ).filter(
    (item): item is FacilityReferralRow =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as FacilityReferralRow).id === "string",
  );
  const activeFacilityId = facility?.organization_id ?? null;

  const payload = (data ?? {}) as WorklistPayload;
  const draftEncounters = Array.isArray(payload.draft_encounters)
    ? payload.draft_encounters
    : [];
  const openOrders = Array.isArray(payload.open_orders) ? payload.open_orders : [];
  const todayPatients = Array.isArray(payload.today_patients) ? payload.today_patients : [];

  const hasAnyRows =
    draftEncounters.length > 0 ||
    openOrders.length > 0 ||
    referrals.length > 0 ||
    todayPatients.length > 0;

  return (
    <div>
      <MotionEnter delayMs={0}>
        <PageHeader
          kicker="Clinician desk"
          title="My clinical work"
          subtitle={
            payload.acting_facility_name
              ? `${payload.acting_facility_name} · Everything waiting on you right now.`
              : "Everything waiting on you right now."
          }
          actions={
            <>
              <Link
                href="/worklist/results"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line px-3.5 py-2 text-xs font-semibold"
              >
                Critical results
              </Link>
              {!inpatientAccess.error && inpatientAccess.data === true && (
                <Link href="/operations/inpatient" className="inline-flex items-center rounded-[var(--radius-sm)] border border-line px-3.5 py-2 text-xs font-semibold">
                  Inpatient bed operations
                </Link>
              )}
              <div role="group" aria-label="Scan patient card"><QrCardScanner /></div>
              {providerBadge && <div role="group" aria-label="Show my provider badge"><ProviderBadgeModal badge={providerBadge} /></div>}
              <Link
                href="/reception"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Find patient</span>
              </Link>
              <Link
                href="/schedule"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
              >
                <Calendar className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                <span>Schedule</span>
              </Link>
            </>
          }
        />
      </MotionEnter>

      {sp.ok === "cancelled" && <Banner tone="success">Order cancelled.</Banner>}
      {sp.ok === "referral_accepted" && (
        <Banner tone="success">Specialist referral accepted.</Banner>
      )}
      {sp.ok === "referral_completed" && (
        <Banner tone="success">Specialist referral marked completed.</Banner>
      )}
      {sp.ok === "referral_declined" && (
        <Banner tone="success">Specialist referral declined.</Banner>
      )}
      {sp.ok === "referral_cancelled" && (
        <Banner tone="success">Specialist referral cancelled.</Banner>
      )}
      {sp.ok === "referral_reviewed" && <Banner tone="success">Referral response reviewed.</Banner>}
      {sp.err && (
        <Banner tone="danger">
          {sp.err === "referral_response_changed" ? "The referral response has changed. Review the current response." : refusal(sp.err)}
        </Banner>
      )}
      {!facility && (
        <Banner tone="warn">Choose the facility you are working at with Switch facility at the top, then your work appears here.</Banner>
      )}
      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      {refillsWaiting > 0 && (
        <Banner tone="warn">
          {refillsWaiting === 1 ? "1 patient refill request is" : `${refillsWaiting} patient refill requests are`} waiting for your review.{" "}
          <Link href="/pharmacy?view=refills" className="font-semibold underline underline-offset-2">Review refill requests</Link>
        </Banner>
      )}
      {referralsRes.unavailable && <Banner tone="warn">Referrals could not be loaded. Refresh to try again.</Banner>}
      {!error && !referralsRes.unavailable && !hasAnyRows ? (
        <SectionCard>
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
            title="Your worklist is clear"
            description="No draft encounters, open orders, or patients seen today yet. Checked-in patients wait in the waiting room."
            actionHref="/queue"
            actionLabel="Open waiting room"
          />
        </SectionCard>
      ) : (
        <div className="space-y-6">
          {draftEncounters.length > 0 && (
            <SectionCard
              title={`Visits to finish · ${draftEncounters.length}`}
              description="Continue a draft visit to finish and sign the note."
              noPadding
            >
              <div role="region" aria-label="Visit drafts" tabIndex={0} className="overflow-x-auto">
                <table aria-label="Visits to finish" role="table" className={`${styles.table} w-full text-left text-sm`}>
                  <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr role="row">
                      {["Patient", "App ID", "Visit type", "Started", "Status", "Actions"].map(
                        (h) => (
                          <th scope="col" role="columnheader" key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-line">
                    {draftEncounters.map((enc) => (
                      <tr role="row" key={enc.id} className="transition-colors hover:bg-hover/50">
                        <td role="cell" data-wide="true" data-label="Patient" className="whitespace-nowrap px-4 py-3 font-medium">
                          <span>
                            {fullName(enc.patient_given_name, enc.patient_family_name)}
                          </span>
                        </td>
                        <td role="cell" data-label="App ID" className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-3">
                          {enc.patient_app_id ?? "—"}
                        </td>
                        <td role="cell" data-label="Visit type" className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {enc.class_display ?? encounterClassLabel(enc.class_code)}
                        </td>
                        <td role="cell" data-label="Started" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(enc.period_start)}
                        </td>
                        <td role="cell" data-label="Status" className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={enc.status ?? "in-progress"} />
                        </td>
                        <td role="cell" data-wide="true" data-label="Actions" className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/patients/${enc.patient_id}`}
                              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                            >
                              Continue visit
                            </Link>
                            <Link
                              href={`/visits/${enc.id}`}
                              className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                            >
                              View visit
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {openOrders.length > 0 && (
            <SectionCard
              title={`Open orders · ${openOrders.length}`}
              description="Active diagnostic and lab orders authored on your encounters."
              noPadding
            >
              <div role="region" aria-label="Diagnostic orders" tabIndex={0} className="overflow-x-auto">
                <table aria-label="Open orders" role="table" className={`${styles.table} w-full text-left text-sm`}>
                  <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr role="row">
                      {["Patient", "Order", "Priority", "Status", "Authored", "Action"].map(
                        (h) => (
                          <th scope="col" role="columnheader" key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-line">
                    {openOrders.map((order) => (
                      <tr role="row" key={order.id} className="transition-colors hover:bg-hover/50">
                        <td role="cell" data-wide="true" data-label="Patient" className="whitespace-nowrap px-4 py-3">
                          <span>
                            {fullName(order.patient_given_name, order.patient_family_name)}
                          </span>
                          {order.patient_app_id && (
                            <p className="font-mono text-[11px] text-ink-4">
                              {order.patient_app_id}
                            </p>
                          )}
                        </td>
                        <td role="cell" data-wide="true" data-label="Order" className="px-4 py-3 font-medium text-ink-2">
                          {order.code_display ?? "Diagnostic order"}
                        </td>
                        <td role="cell" data-label="Priority" className="whitespace-nowrap px-4 py-3">
                          <PriorityBadge priority={order.priority} />
                        </td>
                        <td role="cell" data-label="Status" className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={order.status ?? "ordered"} />
                        </td>
                        <td role="cell" data-label="Authored" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(order.authored_on)}
                        </td>
                        <td role="cell" data-wide="true" data-label="Actions" className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/patients/${order.patient_id}`}
                              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                            >
                              Open chart
                            </Link>
                            <details className="max-w-full text-sm">
                              <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-2">Cancel order</summary>
                              <p className="my-2 max-w-56 whitespace-normal text-xs text-ink-2">Cancel {order.code_display ?? "this order"} for {fullName(order.patient_given_name, order.patient_family_name)}?</p>
                              <form action={cancelOrder}>
                                <input type="hidden" name="serviceRequestId" value={order.id} />
                                <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/15">
                                  Confirm cancel
                                </SubmitButton>
                              </form>
                            </details>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {referrals.length > 0 && (
            <SectionCard
              title={`Specialist referrals · ${referrals.length}`}
              titleId="worklist-referrals-heading"
              description="Cross-facility and open specialty referrals requiring triage, acceptance, or completion."
              noPadding
            >
              <div
                role="region"
                tabIndex={0}
                aria-label="Specialist referrals queue"
                className="overflow-x-auto"
              >
                <table aria-label="Specialist referrals" role="table" className={`${styles.table} w-full text-left text-sm`}>
                  <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr role="row">
                      {["Patient", "Specialty & indication", "Priority", "Status", "Created", "Actions"].map(
                        (h) => (
                          <th scope="col" role="columnheader" key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-line">
                    {referrals.map((ref) => {
                      const isTerminal =
                        ref.status === "completed" ||
                        ref.status === "declined" ||
                        ref.status === "cancelled";
                      const canRespond =
                        Boolean(activeFacilityId) &&
                        !isTerminal &&
                        (ref.to_facility_id === activeFacilityId ||
                          (ref.to_facility_id === null &&
                            ref.from_facility_id === activeFacilityId));
                      const canCancel =
                        Boolean(activeFacilityId) &&
                        !isTerminal &&
                        ref.from_facility_id === activeFacilityId;

                      return (
                        <tr role="row" key={ref.id} className="align-top transition-colors hover:bg-hover/50">
                          <td role="cell" data-wide="true" data-label="Patient" className="whitespace-nowrap px-4 py-3">
                            <span>
                              {ref.full_name ?? "Unnamed patient"}
                            </span>
                            {ref.app_id && (
                              <p className="font-mono text-[11px] text-ink-4">{ref.app_id}</p>
                            )}
                          </td>
                          <td role="cell" data-wide="true" data-label="Specialty and indication" className="min-w-[220px] px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink">
                                {ref.target_specialty}
                              </span>
                              <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-3">
                                {ref.direction}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-ink-2">
                              {ref.reason_text}
                            </p>
                            {ref.clinical_notes && (
                              <p className="mt-0.5 text-xs text-ink-3">Notes: {ref.clinical_notes}</p>
                            )}
                            {isTerminal && (
                              <p className="mt-1 whitespace-pre-wrap break-words text-xs text-ink-3">
                                {ref.response_note
                                  ? `Response: ${ref.response_note}`
                                  : ref.withdrawn_by_sender
                                    ? "The sending clinician cancelled this referral."
                                    : "No written response was recorded."}
                              </p>
                            )}
                            {ref.review_disposition && (
                              <p className="mt-1 whitespace-pre-wrap break-words text-xs text-ink-3">Disposition: {ref.review_disposition}</p>
                            )}
                          </td>
                          <td role="cell" data-label="Priority" className="whitespace-nowrap px-4 py-3">
                            <PriorityBadge priority={ref.priority} />
                          </td>
                          <td role="cell" data-label="Status" className="whitespace-nowrap px-4 py-3">
                            <StatusBadge status={ref.status} />
                            {isTerminal && ref.responded_at && (
                              <p className="mt-1 whitespace-normal text-xs text-ink-3">
                                {ref.withdrawn_by_sender
                                  ? "Withdrawn by the sending clinician"
                                  : ref.response_reviewed_at
                                    ? "Response reviewed"
                                    : "Sending team review pending"}
                              </p>
                            )}
                          </td>
                          <td role="cell" data-label="Created" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                            {formatTimestamp(ref.created_at)}
                          </td>
                          <td role="cell" data-wide="true" data-label="Actions" className="whitespace-nowrap px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isTerminal && ref.can_review_response && ref.responded_at && !ref.response_reviewed_at && (
                                <form action={reviewReferralResponse} className="grid gap-1">
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="responseAt" value={ref.responded_at} />
                                  <label className="grid gap-1 text-xs">
                                    Follow-up disposition
                                    <textarea name="disposition" rows={2} minLength={10} maxLength={4000} required className="rounded border border-line bg-surface p-1" />
                                  </label>
                                  <SubmitButton className="rounded border border-line px-2 py-1 text-xs font-semibold">Record review</SubmitButton>
                                </form>
                              )}
                              {canRespond && ref.status === "pending" && (
                                <form action={updateReferralStatus}>
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="status" value="accepted" />
                                  <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                                    Accept
                                  </SubmitButton>
                                </form>
                              )}
                              {canRespond && (
                                <form action={updateReferralStatus} className="grid gap-1">
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="status" value="completed" />
                                  <label className="grid gap-1 text-xs">
                                    Response to sending team
                                    <textarea name="responseNote" rows={2} maxLength={4000} required className="rounded border border-line bg-surface p-1" />
                                  </label>
                                  <SubmitButton className="rounded-[var(--radius-sm)] border border-success/40 bg-success-surface px-2.5 py-1 text-xs font-medium text-success hover:bg-success/15">
                                    Complete
                                  </SubmitButton>
                                </form>
                              )}
                              {canRespond && (
                                <form action={updateReferralStatus}>
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="status" value="declined" />
                                  <SubmitButton className="rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2.5 py-1 text-xs font-medium text-warn hover:bg-warn/15">
                                    Decline
                                  </SubmitButton>
                                </form>
                              )}
                              {canCancel && (
                                <form action={updateReferralStatus}>
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="status" value="cancelled" />
                                  <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/15">
                                    Cancel
                                  </SubmitButton>
                                </form>
                              )}
                              <Link
                                href={`/patients/${ref.patient_id}`}
                                className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                              >
                                Open chart
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {todayPatients.length > 0 && (
            <SectionCard
              title={`Today's patients · ${todayPatients.length}`}
              description="Patients with encounters recorded by you during the facility-local day."
              noPadding
            >
              <div role="region" aria-label="Patients seen today" tabIndex={0} className="overflow-x-auto">
                <table aria-label="Patients seen today" role="table" className={`${styles.table} w-full text-left text-sm`}>
                  <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr role="row">
                      {["Patient", "App ID", "Sex", "Birth date", "Last seen", "Action"].map(
                        (h) => (
                          <th scope="col" role="columnheader" key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-line">
                    {todayPatients.map((patient) => (
                      <tr role="row" key={patient.id} className="transition-colors hover:bg-hover/50">
                        <td role="cell" data-wide="true" data-label="Patient" className="whitespace-nowrap px-4 py-3 font-medium">
                          <span>
                            {fullName(patient.given_name, patient.family_name)}
                          </span>
                        </td>
                        <td role="cell" data-label="App ID" className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-3">
                          {patient.app_id ?? "—"}
                        </td>
                        <td role="cell" data-label="Sex" className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {titleCase(patient.gender)}
                        </td>
                        <td role="cell" data-label="Birth date" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {patient.birth_date ?? "—"}
                        </td>
                        <td role="cell" data-label="Last seen" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(patient.last_seen)}
                        </td>
                        <td role="cell" data-wide="true" data-label="Action" className="whitespace-nowrap px-4 py-3">
                          <Link
                            href={`/patients/${patient.id}`}
                            className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                          >
                            Open chart
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
}
