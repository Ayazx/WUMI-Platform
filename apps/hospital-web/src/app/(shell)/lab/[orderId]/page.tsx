import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  FlaskConical,
  Lock,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { PrintButton } from "@/components/print-button";
import {
  CriticalAckBanner,
  type FlaggedAnalyte,
} from "@/components/critical-ack-banner";
import { refusal } from "@/lib/errors";
import {
  holdLabOrder,
  rejectLabOrder,
  releaseReport,
  saveResults,
} from "./actions";

export const instant = false;

type OrderDetail = {
  id: string;
  patient_app_id: string;
  code_system: string;
  code_code: string;
  code_display: string;
  priority: string;
  status: string;
  authored_on?: string | null;
  reason: string | null;
  patient_age: number | null;
  patient_sex: string | null;
  diagnostic_report_id: string | null;
};

type Component = {
  component_system: string;
  component_code: string;
  default_unit: string | null;
  display_order: number;
};

type Range = {
  loinc_code: string;
  unit: string | null;
  sex: string | null;
  normal_low: number | null;
  normal_high: number | null;
};

type Draft = {
  code: string;
  code_display: string | null;
  value_quantity: number | null;
  value_codeable_system?: string | null;
  value_codeable_code?: string | null;
  value_codeable_display?: string | null;
  unit: string | null;
  interpretation: string | null;
};

type ValueSetOption = {
  loinc_code: string;
  answer_system: string;
  answer_code: string;
  answer_display: string;
  display_order: number;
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

const CRITICAL_FLAGS = new Set(["LL", "HH", "CRIT", "AA"]);
const ABNORMAL_FLAGS = new Set(["L", "H", "A"]);

type TatTone = "danger" | "warn" | "default";

function formatOrderTat(
  authoredOn: string | null | undefined,
  priority: string | null | undefined,
): { label: string; tone: TatTone } | null {
  if (!authoredOn) return null;
  const startMs = Date.parse(authoredOn);
  if (Number.isNaN(startMs)) return null;

  const totalMinutes = Math.max(0, Math.floor((Date.now() - startMs) / 60_000));
  let label: string;
  if (totalMinutes < 1) {
    label = "<1m";
  } else if (totalMinutes < 60) {
    label = `${totalMinutes}m`;
  } else if (totalMinutes < 1440) {
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    label = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  } else {
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    label = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }

  const normalizedPriority = (priority ?? "routine").toLowerCase();
  let tone: TatTone = "default";
  if (normalizedPriority === "stat" || normalizedPriority === "urgent") {
    if (totalMinutes > 60) tone = "danger";
    else if (totalMinutes >= 40) tone = "warn";
  } else if (normalizedPriority === "asap") {
    if (totalMinutes > 240) tone = "danger";
    else if (totalMinutes >= 150) tone = "warn";
  } else {
    if (totalMinutes > 1440) tone = "danger";
    else if (totalMinutes >= 1080) tone = "warn";
  }

  return { label, tone };
}

function tatBadgeClass(tone: TatTone): string {
  if (tone === "danger") {
    return "border-danger/45 bg-danger-surface text-danger";
  }
  if (tone === "warn") {
    return "border-warn/45 bg-warn-surface text-warn";
  }
  return "border-line-strong bg-raised text-ink-2";
}

function flagBadgeClass(flag: string): string {
  const upper = flag.toUpperCase();
  if (CRITICAL_FLAGS.has(upper)) {
    return "border-danger/45 bg-danger-surface text-danger";
  }
  if (ABNORMAL_FLAGS.has(upper)) {
    return "border-warn/45 bg-warn-surface text-warn";
  }
  if (upper === "N") {
    return "border-success/35 bg-success-surface text-success";
  }
  return "border-line-strong bg-raised text-ink-3";
}

export default async function LabResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { orderId } = await params;
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const detail = await supabase.rpc("api_get_lab_order_detail", {
    p_order_id: orderId,
  });
  if (detail.error) {
    return (
      <div>
        <PageHeader
          backHref="/lab"
          backLabel="Lab inbox"
          kicker="Diagnostics · Lab Order"
          title="Order unavailable"
        />
        <Banner tone="danger">{refusal(detail.error.message)}</Banner>
      </div>
    );
  }
  const order = (detail.data ?? null) as OrderDetail | null;
  if (!order) {
    return (
      <div>
        <PageHeader
          backHref="/lab"
          backLabel="Lab inbox"
          kicker="Diagnostics · Lab Order"
          title="Order not found"
        />
        <SectionCard>
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No order with that id is visible to you"
            description="Return to the lab inbox to claim or open an active diagnostic order."
            actionHref="/lab"
            actionLabel="Back to lab inbox"
          />
        </SectionCard>
      </div>
    );
  }

  const reportId = String(order.diagnostic_report_id ?? "");

  const [components, draft] = await Promise.all([
    supabase
      .from("panel_components")
      .select("component_system, component_code, default_unit, display_order")
      .eq("panel_system", order.code_system)
      .eq("panel_code", order.code_code)
      .order("display_order"),
    reportId
      ? supabase.rpc("api_get_lab_result_draft", {
          p_diagnostic_report_id: reportId,
        })
      : Promise.resolve({ data: [] as Draft[] }),
  ]);

  const rows = (components.data ?? []) as Component[];

  // Reference ranges come from the seeded catalog, which is explicitly a
  // LAB-CONFIRMABLE PREFILL and NOT authoritative (DF-48). Showing it is the point: a tech entering
  // a haemoglobin must see what normal looks like. Sending it with the value is what lets the
  // database flag the result, which it can only do when it has a range to compare against.
  const { data: rangeRows } = rows.length
    ? await supabase
        .from("analyte_reference_catalog")
        .select("loinc_code, unit, sex, normal_low, normal_high")
        .in(
          "loinc_code",
          rows.map((r) => r.component_code),
        )
    : { data: [] as Range[] };
  const catalog = (rangeRows ?? []) as Range[];
  const rangeFor = (code: string) =>
    catalog.find((r) => r.loinc_code === code && r.sex === order.patient_sex) ??
    catalog.find((r) => r.loinc_code === code && r.sex === "both") ??
    catalog.find((r) => r.loinc_code === code) ??
    null;

  const names = new Map<string, string>();
  const valueSets = new Map<string, ValueSetOption[]>();
  if (rows.length > 0) {
    const componentCodes = rows.map((r) => r.component_code);
    const [{ data: codes }, { data: vsRows }] = await Promise.all([
      supabase
        .from("codes")
        .select("code, display")
        .eq("system", "http://loinc.org")
        .in("code", componentCodes),
      supabase
        .from("analyte_value_sets")
        .select(
          "loinc_code, answer_system, answer_code, answer_display, display_order",
        )
        .eq("loinc_system", "http://loinc.org")
        .in("loinc_code", componentCodes)
        .order("display_order"),
    ]);
    for (const c of (codes ?? []) as { code: string; display: string }[]) {
      names.set(c.code, c.display);
    }
    for (const vs of (vsRows ?? []) as ValueSetOption[]) {
      const list = valueSets.get(vs.loinc_code) ?? [];
      list.push(vs);
      valueSets.set(vs.loinc_code, list);
    }
  }
  const entered = new Map(
    ((draft.data ?? []) as Draft[]).map((d) => [d.code, d]),
  );
  const released = order.status === "completed";
  const orderTat = formatOrderTat(order.authored_on, order.priority);

  const flaggedAnalytes: FlaggedAnalyte[] = [];
  const seenCodes = new Set<string>();
  for (const c of rows) {
    seenCodes.add(c.component_code);
    const prior = entered.get(c.component_code);
    const flag = (prior?.interpretation ?? "").trim().toUpperCase();
    if (!CRITICAL_FLAGS.has(flag) && !ABNORMAL_FLAGS.has(flag)) continue;
    const range = rangeFor(c.component_code);
    const unit = prior?.unit ?? c.default_unit ?? "";
    const value =
      prior?.value_codeable_display ??
      (prior?.value_quantity != null ? String(prior.value_quantity) : "—");
    const reference = range
      ? `${range.normal_low ?? "—"}–${range.normal_high ?? "—"} ${range.unit ?? ""}`.trim()
      : "—";
    flaggedAnalytes.push({
      code: c.component_code,
      name: names.get(c.component_code) ?? prior?.code_display ?? c.component_code,
      value,
      unit,
      flag,
      reference,
    });
  }
  for (const [code, prior] of entered.entries()) {
    if (seenCodes.has(code)) continue;
    const flag = (prior.interpretation ?? "").trim().toUpperCase();
    if (!CRITICAL_FLAGS.has(flag) && !ABNORMAL_FLAGS.has(flag)) continue;
    const range = rangeFor(code);
    flaggedAnalytes.push({
      code,
      name: prior.code_display ?? names.get(code) ?? code,
      value:
        prior.value_codeable_display ??
        (prior.value_quantity != null ? String(prior.value_quantity) : "—"),
      unit: prior.unit ?? "",
      flag,
      reference: range
        ? `${range.normal_low ?? "—"}–${range.normal_high ?? "—"} ${range.unit ?? ""}`.trim()
        : "—",
    });
  }

  const criticalCount = flaggedAnalytes.filter((a) =>
    CRITICAL_FLAGS.has(a.flag),
  ).length;
  const abnormalCount = flaggedAnalytes.filter((a) =>
    ABNORMAL_FLAGS.has(a.flag),
  ).length;

  const demographics = [
    order.patient_app_id,
    order.patient_age != null ? `${order.patient_age}y` : null,
    order.patient_sex ?? null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/lab"
        backLabel="Lab inbox"
        kicker={`Lab Order · LOINC ${order.code_code}`}
        title={order.code_display}
        subtitle={demographics}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${priorityBadgeClass(order.priority)}`}
            >
              {order.priority}
            </span>
            {orderTat && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${tatBadgeClass(orderTat.tone)}`}
              >
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>TAT {orderTat.label}</span>
              </span>
            )}
            {criticalCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  {criticalCount} critical
                  {abnormalCount > 0 ? ` · ${abnormalCount} abnormal` : ""}
                </span>
              </span>
            ) : abnormalCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/45 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                <AlertTriangle
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>{abnormalCount} abnormal</span>
              </span>
            ) : null}
            <StatusBadge status={released ? "signed" : order.status} />
            <PrintButton label="Print lab report" />
          </div>
        }
      />

      {/* The database owns release state; this label only restates it. Unsigned results are never
          presented as final, even after they have been saved and are readable. */}
      {!released && entered.size > 0 && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-warn/45 bg-warn-surface px-4 py-3 text-warn shadow-[var(--lift-sm)]">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold uppercase tracking-[0.06em] leading-relaxed">
            Provisional — saved, not yet released to the patient or ordering
            clinician
          </p>
        </div>
      )}

      {(sp.err || sp.ok) && (
        <Banner tone={sp.err ? "danger" : "success"}>
          {sp.err ? refusal(sp.err) : `Saved ${sp.ok} result(s).`}
        </Banner>
      )}

      {order.reason && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-line bg-raised px-4 py-3 shadow-[var(--lift-sm)]">
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-ink-4"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-4">
              Clinical reason
            </p>
            <p className="mt-0.5 max-w-prose text-sm text-ink-2">
              {order.reason}
            </p>
          </div>
        </div>
      )}

      {flaggedAnalytes.length > 0 && (
        <CriticalAckBanner
          orderId={orderId}
          flaggedAnalytes={flaggedAnalytes}
        />
      )}

      <SectionCard
        title="Analyte results"
        titleId="analyte-results-heading"
        description="Enter numeric values or select coded findings. Reference ranges are prefilled from the catalog for lab confirmation."
        noPadding
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No analyte map for this panel"
            description="No analyte map for this panel, so there is nothing to enter yet."
          />
        ) : (
          <form action={saveResults}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="reportId" value={reportId} />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-band/50 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Analyte</th>
                    <th className="px-4 py-3 font-semibold">Value</th>
                    <th className="px-4 py-3 font-semibold">Unit</th>
                    <th className="px-4 py-3 font-semibold">Reference</th>
                    <th className="px-4 py-3 font-semibold">Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((c) => {
                    const prior = entered.get(c.component_code);
                    const unit = prior?.unit ?? c.default_unit ?? "";
                    const range = rangeFor(c.component_code);
                    const options = valueSets.get(c.component_code) ?? [];
                    const priorCoded =
                      prior?.value_codeable_system && prior?.value_codeable_code
                        ? `${prior.value_codeable_system}|${prior.value_codeable_code}|${prior.value_codeable_display ?? ""}`
                        : "";
                    const flag = prior?.interpretation ?? "";
                    const upperFlag = flag.trim().toUpperCase();
                    const rowToneClass = CRITICAL_FLAGS.has(upperFlag)
                      ? "bg-danger-surface/10 hover:bg-danger-surface/20"
                      : ABNORMAL_FLAGS.has(upperFlag)
                        ? "bg-warn-surface/10 hover:bg-warn-surface/20"
                        : "hover:bg-hover/50";
                    return (
                      <tr
                        key={c.component_code}
                        className={`transition-colors ${rowToneClass}`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-ink">
                              {names.get(c.component_code) ?? c.component_code}
                            </span>
                            <span className="font-mono text-xs text-ink-4">
                              {c.component_code}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          {options.length > 0 ? (
                            <select
                              aria-label={`Value for ${c.component_code}`}
                              name={`c:|${c.component_system}|${c.component_code}|${encodeURIComponent(
                                names.get(c.component_code) ?? c.component_code,
                              )}`}
                              defaultValue={priorCoded}
                              className="w-44 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 py-1.5 text-sm text-ink"
                            >
                              <option value="">Select…</option>
                              {options.map((opt) => (
                                <option
                                  key={`${opt.answer_system}|${opt.answer_code}`}
                                  value={`${opt.answer_system}|${opt.answer_code}|${opt.answer_display}`}
                                >
                                  {opt.answer_display}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              aria-label={`Value for ${c.component_code}`}
                              // The field name is an untrusted transport key: code, display and unit.
                              // The server re-reads the reference range and display from the database,
                              // so editing this hidden key cannot change a result's abnormal flag.
                              name={`v:|${c.component_system}|${c.component_code}|${encodeURIComponent(
                                names.get(c.component_code) ?? c.component_code,
                              )}|${unit}|${range?.normal_low ?? ""}|${range?.normal_high ?? ""}`}
                              defaultValue={prior?.value_quantity ?? ""}
                              inputMode="decimal"
                              className="w-32 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 py-1.5 font-mono text-sm text-ink tabular-nums"
                            />
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-ink-3">
                          {unit || "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-ink-3">
                          {range
                            ? `${range.normal_low ?? "—"}–${range.normal_high ?? "—"} ${range.unit ?? ""}`.trim()
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {flag ? (
                            <span
                              className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${flagBadgeClass(flag)}`}
                            >
                              {flag}
                            </span>
                          ) : (
                            <span className="text-xs text-ink-4">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="print:hidden flex flex-wrap items-center justify-between gap-3 border-t border-line bg-band/40 px-5 py-3.5">
              <p className="text-xs text-ink-3">
                Saved results stay provisional until signed and released below.
              </p>
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold hover:bg-accent-hover">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save results</span>
              </SubmitButton>
            </div>
          </form>
        )}
      </SectionCard>

      {!released && rows.length > 0 && reportId && (
        <SectionCard
          title="Sign and release report"
          titleId="sign-release-heading"
          description="Releasing publishes the report to the patient and the ordering clinician. Abnormal values are flagged by the database, not by this screen."
          className="print:hidden"
        >
          <form action={releaseReport} className="max-w-xl">
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="reportId" value={reportId} />
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <PasswordInput
                  name="stepupPassword"
                  required
                  placeholder="your password"
                  aria-label="Password to sign the report"
                  className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4"
                />
              </div>
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-4 py-2 text-xs font-semibold text-ink hover:border-accent-ink/50 hover:bg-hover">
                <Lock
                  className="h-3.5 w-3.5 text-accent-ink"
                  aria-hidden="true"
                />
                <span>Sign and release</span>
              </SubmitButton>
            </div>
          </form>
        </SectionCard>
      )}

      {!released && (order.status === "active" || order.status === "on-hold") && (
        <SectionCard
          title="Order actions"
          titleId="order-actions-heading"
          description="Place this order on hold while awaiting specimen clarification, or reject it with a clinical reason to notify the ordering clinician."
          className="print:hidden"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-band/40 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Hold order</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  Pauses processing and notifies the ordering clinician without
                  cancelling the request.
                </p>
              </div>
              <form action={holdLabOrder} className="shrink-0">
                <input type="hidden" name="orderId" value={orderId} />
                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/45 bg-warn-surface px-3.5 py-2 text-xs font-semibold text-warn hover:bg-hover">
                  <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Put on hold</span>
                </SubmitButton>
              </form>
            </div>

            <form
              action={rejectLabOrder}
              className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface/20 px-4 py-3.5"
            >
              <input type="hidden" name="orderId" value={orderId} />
              <label
                htmlFor="rejection-reason"
                className="block text-sm font-medium text-ink"
              >
                Rejection reason
              </label>
              <p className="mt-0.5 text-xs text-ink-3">
                Revokes the order and sends an encrypted reason to the ordering
                clinician (minimum 10 characters).
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  id="rejection-reason"
                  name="reason"
                  type="text"
                  required
                  minLength={10}
                  placeholder="Specimen hemolyzed / insufficient volume — please recollect"
                  aria-label="Rejection reason"
                  className="min-w-[240px] flex-1 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4"
                />
                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-4 py-2 text-xs font-semibold text-danger hover:bg-hover">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject order</span>
                </SubmitButton>
              </div>
            </form>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
