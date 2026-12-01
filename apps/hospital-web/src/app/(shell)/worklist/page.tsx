import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  ClipboardCheck,
  Clock,
  FileText,
  FlaskConical,
  Search,
  Stethoscope,
  Users,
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
import { StatGrid } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelOrder, updateReferralStatus } from "./actions";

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
  const [{ data, error }, badgeRes, referralsRes] = await Promise.all([
    facility
      ? supabase.rpc("api_get_clinician_worklist", {
          p_organization_id: facility.organization_id,
        })
      : Promise.resolve({ data: null, error: { message: "not_authorized" } }),
    supabase.rpc("api_get_my_provider_badge"),
    facility
      ? supabase
          .rpc("api_list_facility_referrals", {
            p_facility_id: facility.organization_id,
            p_direction: "all",
            p_status: null,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          )
      : Promise.resolve({ data: null }),
  ]);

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
  const activeReferralCount = referrals.filter(
    (r) => r.status === "pending" || r.status === "accepted",
  ).length;
  const activeFacilityId = facility?.organization_id ?? null;

  const payload = (data ?? {}) as WorklistPayload;
  const draftEncounters = Array.isArray(payload.draft_encounters)
    ? payload.draft_encounters
    : [];
  const openOrders = Array.isArray(payload.open_orders) ? payload.open_orders : [];
  const todayPatients = Array.isArray(payload.today_patients) ? payload.today_patients : [];

  const draftCount = payload.counts?.draft_encounters ?? draftEncounters.length;
  const orderCount = payload.counts?.open_orders ?? openOrders.length;
  const patientCount = payload.counts?.today_patients ?? todayPatients.length;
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
          title="Clinician worklist"
          subtitle={
            payload.acting_facility_name
              ? `${payload.acting_facility_name} · Everything waiting on you right now.`
              : "Everything waiting on you right now."
          }
          actions={
            <>
              <QrCardScanner />
              {providerBadge && <ProviderBadgeModal badge={providerBadge} />}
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
      {sp.err && <Banner tone="danger">{refusal(sp.err)}</Banner>}
      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <MotionEnter delayMs={50}>
        <StatGrid
          items={[
            {
              label: "Draft encounters",
              value: draftCount,
              detail: "In-progress notes to sign",
              tone: draftCount > 0 ? "warn" : "default",
            },
            {
              label: "Open orders",
              value: orderCount,
              detail: "Active lab & diagnostic requests",
              tone: orderCount > 0 ? "accent" : "default",
            },
            {
              label: "Specialist referrals",
              value: activeReferralCount,
              detail: "Active incoming & outgoing",
              tone: activeReferralCount > 0 ? "accent" : "default",
            },
            {
              label: "Patients seen today",
              value: patientCount,
              detail: "Facility-local day",
            },
          ]}
        />
      </MotionEnter>

      {!error && !hasAnyRows ? (
        <SectionCard>
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
            title="Your worklist is clear"
            description="No draft encounters, open orders, or patients seen today yet. Look up a patient or check today's schedule to begin."
            actionHref="/reception"
            actionLabel="Find patient"
          />
        </SectionCard>
      ) : (
        <div className="space-y-6">
          {draftEncounters.length > 0 && (
            <SectionCard
              title={`Draft encounters · ${draftEncounters.length}`}
              description="Open encounters awaiting clinical completion and signature."
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-warn">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Needs signature
                </span>
              }
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr>
                      {["Patient", "App ID", "Visit type", "Started", "Status", "Actions"].map(
                        (h) => (
                          <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {draftEncounters.map((enc) => (
                      <tr key={enc.id} className="transition-colors hover:bg-hover/50">
                        <td className="whitespace-nowrap px-4 py-3 font-medium">
                          <Link
                            href={`/patients/${enc.patient_id}`}
                            className="text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                          >
                            {fullName(enc.patient_given_name, enc.patient_family_name)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-3">
                          {enc.patient_app_id ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {enc.class_display ?? enc.class_code ?? "Outpatient"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(enc.period_start)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={enc.status ?? "in-progress"} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/patients/${enc.patient_id}`}
                              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                            >
                              Open chart →
                            </Link>
                            <Link
                              href={`/visits/${enc.id}`}
                              className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                            >
                              Visit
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
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-accent-ink">
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  In progress
                </span>
              }
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr>
                      {["Patient", "Order", "Priority", "Status", "Authored", "Action"].map(
                        (h) => (
                          <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {openOrders.map((order) => (
                      <tr key={order.id} className="transition-colors hover:bg-hover/50">
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link
                            href={`/patients/${order.patient_id}`}
                            className="font-medium text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                          >
                            {fullName(order.patient_given_name, order.patient_family_name)}
                          </Link>
                          {order.patient_app_id && (
                            <p className="font-mono text-[11px] text-ink-4">
                              {order.patient_app_id}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-ink-2">
                          {order.code_display ?? "Diagnostic order"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <PriorityBadge priority={order.priority} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={order.status ?? "ordered"} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(order.authored_on)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/patients/${order.patient_id}`}
                              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                            >
                              Open chart →
                            </Link>
                            <form action={cancelOrder}>
                              <input type="hidden" name="serviceRequestId" value={order.id} />
                              <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/15">
                                Cancel
                              </SubmitButton>
                            </form>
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
              title={`Specialist Referrals · ${referrals.length}`}
              titleId="worklist-referrals-heading"
              description="Cross-facility and open specialty referrals requiring triage, acceptance, or completion."
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-accent-ink">
                  <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeReferralCount} active
                </span>
              }
              noPadding
            >
              <div
                tabIndex={0}
                aria-label="Specialist referrals queue"
                className="overflow-x-auto"
              >
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr>
                      {["Patient", "Specialty & indication", "Priority", "Status", "Created", "Actions"].map(
                        (h) => (
                          <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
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
                        <tr key={ref.id} className="align-top transition-colors hover:bg-hover/50">
                          <td className="whitespace-nowrap px-4 py-3">
                            <Link
                              href={`/patients/${ref.patient_id}`}
                              className="font-medium text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                            >
                              {ref.full_name ?? "Unnamed patient"}
                            </Link>
                            {ref.app_id && (
                              <p className="font-mono text-[11px] text-ink-4">{ref.app_id}</p>
                            )}
                          </td>
                          <td className="min-w-[220px] px-4 py-3">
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
                              <p className="mt-0.5 text-[11px] text-ink-3">
                                Notes: {ref.clinical_notes}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <PriorityBadge priority={ref.priority} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge status={ref.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                            {formatTimestamp(ref.created_at)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                                <form action={updateReferralStatus}>
                                  <input type="hidden" name="referralId" value={ref.id} />
                                  <input type="hidden" name="status" value="completed" />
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
                                Chart →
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
              action={
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Seen today
                </span>
              }
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                    <tr>
                      {["Patient", "App ID", "Sex", "Birth date", "Last seen", "Action"].map(
                        (h) => (
                          <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {todayPatients.map((patient) => (
                      <tr key={patient.id} className="transition-colors hover:bg-hover/50">
                        <td className="whitespace-nowrap px-4 py-3 font-medium">
                          <Link
                            href={`/patients/${patient.id}`}
                            className="text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                          >
                            {fullName(patient.given_name, patient.family_name)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-3">
                          {patient.app_id ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {titleCase(patient.gender)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {patient.birth_date ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {formatTimestamp(patient.last_seen)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link
                            href={`/patients/${patient.id}`}
                            className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
                          >
                            Open chart →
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
