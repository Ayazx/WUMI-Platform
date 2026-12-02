import { Fragment } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  PauseCircle,
  Pill,
  ShieldAlert,
  XCircle,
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
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  acceptPrescription,
  declinePrescription,
  dispensePrescription,
  holdPrescription,
  reviewPrescriptionRefill,
} from "./actions";
import { DispenseForm } from "./dispense-form";
import { reasonOptions } from "@/lib/pharmacy-ack.mjs";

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

type Finding = {
  finding_id: string;
  tier: string;
  kind: string;
  a: string;
  b: string | null;
  reason: string | null;
  action: string | null;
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

/** `contraindicated` is a non-overridable hard-stop; only `major` findings are overridable. */
const gatingMajor = (findings: Finding[]) =>
  findings.filter((f) => f.tier === "major");
const hardStopContraindicated = (findings: Finding[]) =>
  findings.filter((f) => f.tier === "contraindicated");

type SafetyState = {
  major: Finding[];
  contraindicated: Finding[];
  digest: string | null;
};

function priorityBadgeClass(priority: string): string {
  const normalized = priority.toLowerCase();
  if (normalized === "stat" || normalized === "urgent") {
    return "border-danger/40 bg-danger-surface text-danger";
  }
  if (normalized === "asap") {
    return "border-warn/40 bg-warn-surface text-warn";
  }
  return "border-line-strong bg-raised text-ink-3";
}

export default async function PharmacyPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const [{ data, error }, { data: mine }, { data: pollSeconds }, activeFacility] =
    await Promise.all([
      supabase.rpc("api_get_pharmacy_inbox", {}),
      // The inbox withholds the drug name until a script is claimed (D6-28/D6-39), and a pharmacist
      // must not dispense blind — so claimed rows get their name from the my-work list, which is
      // exactly the surface that may show it.
      supabase.rpc("api_get_pharmacy_prescriptions", {}),
      supabase.rpc("inbox_poll_interval_seconds"),
      selectedFacility(supabase),
    ]);

  const refillRes = activeFacility?.organization_id
    ? await supabase
        .rpc("api_list_prescription_refills", {
          p_patient_id: null,
          p_facility_id: activeFacility.organization_id,
          p_status: null,
        })
        .then(
          (res) => (res.error ? { data: [] } : res),
          () => ({ data: [] }),
        )
    : { data: [] };
  const refillRequests: PrescriptionRefillItem[] = Array.isArray(refillRes.data)
    ? (refillRes.data as PrescriptionRefillItem[])
    : [];
  const canReviewRefills =
    activeFacility?.role === "doctor" || activeFacility?.role === "pharmacist";

  const pollInterval = Number(pollSeconds ?? 30);
  const names = new Map(
    (
      (mine ?? []) as { id: string; medication_code_display: string | null }[]
    ).map((m) => [m.id, m.medication_code_display]),
  );
  const rows = (data ?? []) as Row[];
  const waiting = rows.filter((r) => !r.accepted).length;

  // The safety check is RECOMPUTED by the dispense RPC under its lock; this read exists only so the
  // pharmacist sees the pair and can record a reason before pressing the button. A failed check is
  // carried as the error message, never as "no findings" — fail-closed, like the RPC.
  const safety = new Map<string, SafetyState | string>();
  await Promise.all(
    rows
      .filter((r) => r.accepted && r.status === "active")
      .map(async (r) => {
        const { data: checked, error: checkError } = await supabase.rpc(
          "api_check_medication_safety",
          { p_medication_request_id: r.id },
        );
        if (checkError) {
          safety.set(r.id, checkError.message);
          return;
        }
        const payload = (checked ?? {}) as {
          findings?: Finding[];
          result_digest?: string | null;
        };
        const found = payload.findings ?? [];
        safety.set(r.id, {
          major: gatingMajor(found),
          contraindicated: hardStopContraindicated(found),
          digest: payload.result_digest ?? null,
        });
      }),
  );

  let readyCount = 0;
  let blockedCount = 0;
  let contraindicatedRxCount = 0;
  let contraindicatedFindingsTotal = 0;
  let checkFailedCount = 0;
  let majorRxCount = 0;
  let majorFindingsTotal = 0;
  for (const r of rows) {
    if (!r.accepted || r.status !== "active") continue;
    const check = safety.get(r.id);
    if (typeof check === "string") {
      blockedCount += 1;
      checkFailedCount += 1;
    } else if (check && check.contraindicated.length > 0) {
      blockedCount += 1;
      contraindicatedRxCount += 1;
      contraindicatedFindingsTotal += check.contraindicated.length;
    } else {
      readyCount += 1;
      if (check && check.major.length > 0) {
        majorRxCount += 1;
        majorFindingsTotal += check.major.length;
      }
    }
  }
  const hasSafetyPostureAlert = blockedCount > 0 || majorRxCount > 0;

  const stats: StatItem[] = [
    {
      label: "Waiting (unclaimed)",
      value: waiting,
      detail: "Medication masked until claimed",
      tone: waiting > 0 ? "warn" : "default",
    },
    {
      label: "Claimed & ready",
      value: readyCount,
      detail: "Ready for safety-checked dispense",
      tone: readyCount > 0 ? "accent" : "default",
    },
    {
      label: "Safety holds",
      value: blockedCount,
      detail: "Contraindicated or check failed",
      tone: blockedCount > 0 ? "danger" : "default",
    },
    {
      label: "Total in inbox",
      value: rows.length,
      detail: "Active routed prescriptions",
      tone: "default",
    },
  ];

  return (
    <div>
      <InboxRefresh intervalSeconds={pollInterval} />

      <PageHeader
        kicker="Dispensary · Clinical Pharmacy"
        title="Pharmacy inbox"
        subtitle={`${waiting} waiting to be claimed · ${rows.length} in the inbox`}
        actions={
          <span className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-1.5 font-mono text-[11px] text-ink-3">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-tide"
            />
            <span>Live · {pollInterval}s</span>
          </span>
        }
      />

      <StatGrid items={stats} />

      {(sp.ok || sp.err || error) && (
        <Banner tone={sp.err || error ? "danger" : "success"}>
          {sp.err
            ? refusal(sp.err)
            : error
              ? refusal(error.message)
              : sp.ok === "accepted"
                ? "Prescription claimed."
                : sp.ok === "held"
                  ? "Prescription placed on hold."
                  : sp.ok === "declined"
                    ? "Prescription declined."
                    : "Dispensed."}
        </Banner>
      )}

      {hasSafetyPostureAlert && (
        <section
          aria-label="Clinical safety posture"
          className={`mb-5 rounded-[var(--radius-md)] border p-4 shadow-[var(--lift-sm)] ${
            blockedCount > 0
              ? "border-danger/50 bg-danger-surface/25"
              : "border-warn/45 bg-warn-surface/25"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              {blockedCount > 0 ? (
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warn"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <p
                  className={`font-mono text-[11px] font-semibold uppercase tracking-[0.08em] ${
                    blockedCount > 0 ? "text-danger" : "text-warn"
                  }`}
                >
                  Clinical safety posture ·{" "}
                  {blockedCount > 0
                    ? "Active hard-stop holds"
                    : "Override verification required"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">
                  {blockedCount > 0
                    ? "Contraindicated prescriptions are locked against dispensing at the server — use Hold or Decline to escalate to the prescriber."
                    : "Claimed prescriptions with major interactions require a coded override reason per finding and step-up password verification before dispensing."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {contraindicatedRxCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-raised px-2.5 py-1 font-mono text-[11px] font-semibold text-danger tabular-nums shadow-[var(--lift-sm)]">
                  <ShieldAlert
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {contraindicatedRxCount} hard-stop
                    {contraindicatedRxCount === 1 ? "" : "s"} (
                    {contraindicatedFindingsTotal} finding
                    {contraindicatedFindingsTotal === 1 ? "" : "s"})
                  </span>
                </span>
              )}
              {checkFailedCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-raised px-2.5 py-1 font-mono text-[11px] font-semibold text-danger tabular-nums shadow-[var(--lift-sm)]">
                  <ShieldAlert
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {checkFailedCount} check unavailable (fail-closed)
                  </span>
                </span>
              )}
              {majorRxCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/45 bg-raised px-2.5 py-1 font-mono text-[11px] font-semibold text-warn tabular-nums shadow-[var(--lift-sm)]">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {majorRxCount} major override
                    {majorRxCount === 1 ? "" : "s"} ({majorFindingsTotal}{" "}
                    finding{majorFindingsTotal === 1 ? "" : "s"})
                  </span>
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      <SectionCard
        title="Prescription queue"
        titleId="pharmacy-queue-heading"
        description="Medication names remain masked until claimed. Claimed prescriptions undergo an automated clinical safety check before dispensing."
        noPadding
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="No prescriptions routed to this pharmacy"
            description="Active prescriptions routed to this dispensary will appear here automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-band/50 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                <tr>
                  <th className="px-4 py-3 font-semibold">Patient</th>
                  <th className="px-4 py-3 font-semibold">
                    Medication &amp; category
                  </th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const check = safety.get(r.id);
                  const safetyState =
                    typeof check === "object" && check !== null ? check : null;
                  const findings = safetyState?.major ?? [];
                  const contraindicated = safetyState?.contraindicated ?? [];
                  const checkFailed = typeof check === "string" ? check : null;
                  const formId = `dispense-${r.id}`;
                  return (
                    <Fragment key={r.id}>
                      <tr className="transition-colors hover:bg-hover/60">
                        <td className="px-4 py-3 font-mono text-xs font-medium text-ink tabular-nums">
                          {r.patient_app_id}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {r.accepted ? (
                              <Pill
                                className="h-3.5 w-3.5 shrink-0 text-accent-ink"
                                aria-hidden="true"
                              />
                            ) : (
                              <Lock
                                className="h-3.5 w-3.5 shrink-0 text-ink-4"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={
                                r.accepted
                                  ? "font-medium text-ink"
                                  : "text-ink-3"
                              }
                            >
                              {r.accepted
                                ? (names.get(r.id) ??
                                  r.pharmacy_display_category ??
                                  "—")
                                : "—"}
                            </span>
                            {r.pharmacy_display_category && (
                              <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-1.5 py-0.5 text-[11px] text-ink-3">
                                {r.pharmacy_display_category}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${priorityBadgeClass(r.priority)}`}
                          >
                            {r.priority}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={r.accepted ? "claimed" : r.status}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {!r.accepted && (
                              <form action={acceptPrescription}>
                                <input
                                  type="hidden"
                                  name="requestId"
                                  value={r.id}
                                />
                                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Accept</span>
                                </SubmitButton>
                              </form>
                            )}
                            {r.accepted &&
                              r.status === "active" &&
                              contraindicated.length === 0 &&
                              !checkFailed && (
                                <DispenseForm
                                  formId={formId}
                                  requestId={r.id}
                                  expectedResultDigest={
                                    safetyState?.digest ?? null
                                  }
                                  action={dispensePrescription}
                                  hasMajorFindings={findings.length > 0}
                                />
                              )}
                            {r.accepted &&
                              r.status === "active" &&
                              contraindicated.length > 0 && (
                                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/50 bg-danger-surface px-2.5 py-1 text-xs font-semibold text-danger">
                                  <ShieldAlert
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Blocked — contact prescriber</span>
                                </span>
                              )}
                          </div>
                        </td>
                      </tr>
                      {checkFailed && (
                        <tr className="bg-danger-surface/30">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="flex items-start gap-2.5 text-xs font-medium text-danger">
                              <ShieldAlert
                                className="mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                The safety check could not run (
                                {refusal(checkFailed)}). Dispensing stays
                                blocked until it does — the server refuses too.
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}
                      {contraindicated.length > 0 && (
                        <tr className="bg-danger-surface/25">
                          <td colSpan={5} className="px-4 py-4">
                            <div className="rounded-[var(--radius-md)] border border-danger/50 bg-danger-surface/35 p-4">
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-danger/25 pb-3">
                                <div className="flex items-start gap-2.5 text-danger">
                                  <ShieldAlert
                                    className="mt-0.5 h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] leading-relaxed">
                                    CLINICAL HARD-STOP · DISPENSE BLOCKED
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-danger/45 bg-raised px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger tabular-nums">
                                    {contraindicated.length} contraindicated
                                  </span>
                                  <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                                    Non-overridable
                                  </span>
                                </div>
                              </div>
                              <ul className="grid gap-2.5">
                                {contraindicated.map((f) => (
                                  <li
                                    key={f.finding_id}
                                    className="rounded-[var(--radius-sm)] border border-danger/45 bg-raised p-3.5 shadow-[var(--lift-sm)]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <p className="text-sm font-semibold text-danger">
                                        {f.b ? `${f.a} + ${f.b}` : f.a}
                                      </p>
                                      <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                                        {f.tier} · {f.kind}
                                      </span>
                                    </div>
                                    {(f.reason || f.action) && (
                                      <dl className="mt-2.5 grid gap-2 border-t border-line pt-2.5 sm:grid-cols-2">
                                        {f.reason && (
                                          <div>
                                            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-4">
                                              Clinical mechanism
                                            </dt>
                                            <dd className="mt-0.5 text-xs leading-relaxed text-ink-2">
                                              {f.reason}
                                            </dd>
                                          </div>
                                        )}
                                        {f.action && (
                                          <div>
                                            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                                              Recommended action
                                            </dt>
                                            <dd className="mt-0.5 text-xs leading-relaxed text-ink-2">
                                              {f.action}
                                            </dd>
                                          </div>
                                        )}
                                      </dl>
                                    )}
                                  </li>
                                ))}
                              </ul>
                              <div className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-danger/40 bg-raised px-3.5 py-2.5 text-xs text-ink-2 shadow-[var(--lift-sm)]">
                                <AlertTriangle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger"
                                  aria-hidden="true"
                                />
                                <p className="leading-relaxed">
                                  <span className="font-semibold text-danger">
                                    Prescriber escalation required:
                                  </span>{" "}
                                  Use{" "}
                                  <span className="font-semibold text-ink">
                                    Hold
                                  </span>{" "}
                                  or{" "}
                                  <span className="font-semibold text-ink">
                                    Decline
                                  </span>{" "}
                                  below to notify the ordering clinician and
                                  request an alternative therapy.
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                      {findings.length > 0 && contraindicated.length === 0 && (
                        <tr className="bg-warn-surface/20">
                          <td colSpan={5} className="px-4 py-4">
                            <div className="rounded-[var(--radius-md)] border border-warn/45 bg-warn-surface/25 p-4">
                              <div className="mb-3 border-b border-warn/25 pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-start gap-2.5 text-warn">
                                    <ShieldAlert
                                      className="mt-0.5 h-4 w-4 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] leading-relaxed">
                                      Major interaction override ·{" "}
                                      {findings.length} finding
                                      {findings.length === 1 ? "" : "s"}
                                    </p>
                                  </div>
                                  <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-warn/40 bg-raised px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                    2-step verification
                                  </span>
                                </div>
                                <ol className="mt-2.5 grid gap-2 sm:grid-cols-2">
                                  <li className="rounded-[var(--radius-sm)] border border-warn/35 bg-raised px-3 py-2 text-xs text-ink-2">
                                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                      Step 1 · Override reason
                                    </span>
                                    <p className="mt-0.5 leading-relaxed">
                                      Select a mandatory clinical override
                                      reason for each interaction below (add an
                                      optional rationale note in the dispense
                                      bar if needed).
                                    </p>
                                  </li>
                                  <li className="rounded-[var(--radius-sm)] border border-warn/35 bg-raised px-3 py-2 text-xs text-ink-2">
                                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                      Step 2 · Step-up sign-off
                                    </span>
                                    <p className="mt-0.5 leading-relaxed">
                                      Verify identity with your password in the
                                      dispense bar above and click{" "}
                                      <span className="font-semibold text-ink">
                                        Dispense
                                      </span>
                                      .
                                    </p>
                                  </li>
                                </ol>
                              </div>
                              <ul className="grid gap-3">
                                {findings.map((f) => {
                                  const pairLabel = f.b
                                    ? `${f.a} + ${f.b}`
                                    : f.a;
                                  const selectId = `ack-${r.id}-${f.finding_id}`;
                                  return (
                                    <li
                                      key={f.finding_id}
                                      className="rounded-[var(--radius-sm)] border border-warn/40 bg-raised p-3.5 shadow-[var(--lift-sm)]"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-semibold text-ink">
                                          {pairLabel}
                                        </p>
                                        <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                          {f.tier} · {f.kind}
                                        </span>
                                      </div>
                                      {(f.reason || f.action) && (
                                        <dl className="mt-2 grid gap-2 border-t border-line pt-2 sm:grid-cols-2">
                                          {f.reason && (
                                            <div>
                                              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-4">
                                                Clinical mechanism
                                              </dt>
                                              <dd className="mt-0.5 text-xs leading-relaxed text-ink-2">
                                                {f.reason}
                                              </dd>
                                            </div>
                                          )}
                                          {f.action && (
                                            <div>
                                              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                                Recommended action
                                              </dt>
                                              <dd className="mt-0.5 text-xs leading-relaxed text-ink-2">
                                                {f.action}
                                              </dd>
                                            </div>
                                          )}
                                        </dl>
                                      )}
                                      <div className="mt-3">
                                        <label
                                          htmlFor={selectId}
                                          className="block font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn"
                                        >
                                          Mandatory override reason
                                          <span className="sr-only">
                                            {" "}
                                            for {pairLabel}
                                          </span>
                                        </label>
                                        <select
                                          id={selectId}
                                          form={formId}
                                          name={`ack:${f.finding_id}`}
                                          required
                                          defaultValue=""
                                          className="mt-1 w-full max-w-md rounded-[var(--radius-sm)] border border-warn/50 bg-sunken px-2.5 py-1.5 text-xs text-ink"
                                        >
                                          <option value="" disabled>
                                            Record why this is being dispensed…
                                          </option>
                                          {reasonOptions(f.kind).map((code) => (
                                            <option key={code} value={code}>
                                              {REASONS[code]}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          </td>
                        </tr>
                      )}
                      {r.accepted && r.status === "active" && (
                        <tr className="bg-sunken/35">
                          <td colSpan={5} className="px-4 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-4">
                                Order disposition
                              </span>
                              <div className="flex flex-wrap items-start gap-2">
                                <form action={holdPrescription}>
                                  <input
                                    type="hidden"
                                    name="requestId"
                                    value={r.id}
                                  />
                                  <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2.5 py-1 text-xs font-semibold text-warn hover:bg-hover">
                                    <PauseCircle
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Hold</span>
                                  </SubmitButton>
                                </form>
                                <details className="group">
                                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2.5 py-1 text-xs font-semibold text-danger transition-colors hover:bg-hover [&::-webkit-details-marker]:hidden">
                                    <XCircle
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Decline</span>
                                  </summary>
                                  <form
                                    action={declinePrescription}
                                    className="mt-2 flex flex-wrap items-center gap-1.5"
                                  >
                                    <input
                                      type="hidden"
                                      name="requestId"
                                      value={r.id}
                                    />
                                    <input
                                      name="reason"
                                      type="text"
                                      required
                                      minLength={10}
                                      placeholder="Decline reason (min 10 chars)"
                                      aria-label="Decline reason"
                                      className="w-48 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2 py-1 text-xs text-ink placeholder:text-ink-4"
                                    />
                                    <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2.5 py-1 text-xs font-semibold text-danger hover:bg-hover">
                                      <span>Confirm decline</span>
                                    </SubmitButton>
                                  </form>
                                </details>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {activeFacility?.organization_id && (
        <div className="mt-6">
          <RefillRequestsPanel
            facilityId={activeFacility.organization_id}
            refills={refillRequests}
            canReview={canReviewRefills}
            onReviewAction={reviewPrescriptionRefill}
          />
        </div>
      )}
    </div>
  );
}
