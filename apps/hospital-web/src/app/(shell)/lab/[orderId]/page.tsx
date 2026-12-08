import { ABNORMAL_FLAGS, CRITICAL_FLAGS, ResultFlag } from "@/components/ui/result-flag";
import Link from "next/link";
import { canEditSavedResult, isLabObservationList, isReleasedLabReport, readLabReportContent, resolveOrderReport, savedRange, savedResultValue, type LabOrder } from "@/lib/lab-report";
import "./report-print.css";
import { readReportAlertStatus } from "@/lib/notification-actions";
import { WumiLogo } from "@/components/brand/wumi-logo";
import {
  AlertTriangle,
  Clock,
  FileText,
  FlaskConical,
  Lock,
  PauseCircle,
  PlayCircle,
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
import { authoritativeRange } from "@/lib/lab-observations.mjs";
import {
  holdLabOrder,
  rejectLabOrder,
  resumeLabOrder,
  releaseReport,
  openLabAttachment,
  saveResults,
} from "./actions";

export const instant = false;

type Component = {
  component_system: string;
  component_code: string;
  default_unit: string | null;
  required_for_structured_release?: boolean;
  display_order: number;
};

type Range = {
  loinc_code: string;
  unit: string | null;
  sex: string | null;
  normal_low: number | null;
  normal_high: number | null;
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
    return "border-warn/40 bg-warn-surface text-warn";
  }
  if (normalized === "asap") {
    return "border-warn/40 bg-warn-surface text-warn";
  }
  return "border-line-strong bg-raised text-ink-3";
}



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

function formatLabReportDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toISOString();
}

export default async function LabResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ ok?: string; err?: string; view?: string; notice?: string }>;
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
  const order = (detail.data ?? null) as LabOrder | null;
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

  if (order.id !== orderId || typeof order.patient_app_id !== "string" ||
      typeof order.priority !== "string" || typeof order.status !== "string") {
    return <div><PageHeader title="Order unavailable" backHref="/lab" backLabel="Lab inbox" />
      <Banner tone="danger">{refusal("report_data_unavailable")}</Banner></div>;
  }
  const report = await resolveOrderReport(supabase, order, orderId);
  const reportId = report.id;

  const { content, error: contentError } = await readLabReportContent(supabase, reportId, orderId);
  const released = content !== null && isReleasedLabReport(content.status);
  const active = order.status === "active" && !released && !contentError
    && (!content || ["registered", "partial", "preliminary"].includes(content.status));
  const reviewing = active && sp.view === "review";
  const editResults = active && !reviewing;
  const [components, draft] = await Promise.all([
    active
      ? supabase
          .from("panel_components")
          .select("component_system, component_code, default_unit, display_order, required_for_structured_release")
          .eq("panel_system", order.code_system)
          .eq("panel_code", order.code_code)
          .order("display_order")
      : Promise.resolve({ data: [], error: null }),
    reportId && !released && !contentError
      ? supabase.rpc("api_get_lab_result_draft", {
          p_diagnostic_report_id: reportId,
        })
      : Promise.resolve({ data: content?.observations ?? [], error: null }),
  ]);

  const rows = (Array.isArray(components.data) ? components.data : []) as Component[];

  // Do not apply the legacy generic prefill to the new structured release templates.
  // A clinically validated local range is a separate dependency.
  const requiresValidatedRanges = rows.some(row => row.required_for_structured_release);
  const { data: rangeRows, error: rangeError } = rows.length && !requiresValidatedRanges
    ? await supabase
        .from("analyte_reference_catalog")
        .select("loinc_code, unit, sex, normal_low, normal_high")
        .in(
          "loinc_code",
          rows.map((r) => r.component_code),
        )
    : { data: [] as Range[], error: null };
  const catalog = (rangeRows ?? []) as Range[];
  const rangeFor = (code: string, unit: string | null) => {
    const range = authoritativeRange(catalog, code, order.patient_sex, unit);
    return range && (range.low != null || range.high != null) ? range : null;
  };

  const names = new Map<string, string>();
  let catalogError = rangeError?.message;
  const valueSets = new Map<string, ValueSetOption[]>();
  if (rows.length > 0) {
    const componentCodes = rows.map((r) => r.component_code);
    const [{ data: codes, error: codeError }, { data: vsRows, error: optionsError }] = await Promise.all([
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
    catalogError ??= codeError?.message ?? optionsError?.message;
    for (const c of (codes ?? []) as { code: string; display: string }[]) {
      names.set(c.code, c.display);
    }
    for (const vs of (vsRows ?? []) as ValueSetOption[]) {
      const list = valueSets.get(vs.loinc_code) ?? [];
      list.push(vs);
      valueSets.set(vs.loinc_code, list);
    }
  }
  const saved = isLabObservationList(draft.data) ? draft.data : [];
  const resultError = report.error ?? contentError ?? draft.error?.message
    ?? (!isLabObservationList(draft.data) ? "report_data_unavailable" : null)
    ?? (active ? components.error?.message ?? (!Array.isArray(components.data) ? "report_data_unavailable" : null) ?? catalogError : null);
  const hasReportArtifact = Boolean(content?.conclusion?.trim() || content?.attachments.length);
  const hasStructuredResults = saved.some(result => result.status !== "entered-in-error");
  const missingRequired = reviewing && hasStructuredResults ? rows.filter(row =>
    row.required_for_structured_release && !saved.some(result =>
      result.code === row.component_code && result.code_system === row.component_system
      && result.status !== "entered-in-error" && Number.isFinite(result.value_quantity)
      && result.unit === row.default_unit)
  ) : [];
  const missingReleasedPayload = released && !resultError && !hasReportArtifact && saved.length === 0;
  const orderTat = active ? formatOrderTat(order.authored_on, order.priority) : null;
  const backHref = released || order.status === "completed" ? "/lab?view=history" : "/lab?view=progress";

  const flaggedAnalytes: FlaggedAnalyte[] = saved.flatMap((result) => {
    const flag = (result.interpretation ?? "").trim().toUpperCase();
    if (result.status === "entered-in-error" || (!CRITICAL_FLAGS.has(flag) && !ABNORMAL_FLAGS.has(flag))) return [];
    const code = result.code || result.code_display || "Uncoded observation";
    return [{
      code, name: result.code_display ?? names.get(code) ?? code, value: savedResultValue(result),
      unit: result.unit ?? "", flag, reference: savedRange(result),
      critical: CRITICAL_FLAGS.has(flag) || (flag === "A" && result.interpretation_overridden === true),
    }];
  });
  const criticalCount = flaggedAnalytes.filter(a => a.critical).length;
  const abnormalCount = flaggedAnalytes.length - criticalCount;

  const alertStatus = released && criticalCount > 0 && reportId && !resultError
    ? await readReportAlertStatus(reportId) : "unavailable";
  const demographics = [
    order.patient_app_id,
    order.patient_age != null ? `${order.patient_age}y` : null,
    order.patient_sex ?? null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={`space-y-6 ${released || reviewing ? "lab-report-sheet" : ""}`}>
      <div className="hidden print:block">
        <WumiLogo variant="full" size="md" />
        {reportId && <p className="mt-2 break-all text-xs text-ink-2">Report reference {reportId}</p>}
      </div>
      <PageHeader
        backHref={backHref}
        backLabel="Back to lab orders"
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
                <span>Time since order {orderTat.label}</span>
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
            <StatusBadge status={released ? content?.status ?? "signed" : order.status} />
            {(released || reviewing) && !resultError && !missingReleasedPayload && <PrintButton label={released ? "Print lab report" : "Print provisional results"} />}
          </div>
        }
      />

      {/* The database owns release state; this label only restates it. Unsigned results are never
          presented as final, even after they have been saved and are readable. */}
      {!released && !resultError && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-warn/45 bg-warn-surface px-4 py-3 text-warn shadow-[var(--lift-sm)]">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold uppercase tracking-[0.06em] leading-relaxed">
            {active || order.status === "on-hold" ? "Saved results are provisional. Signing and releasing the report marks them final." : "This order has no released report."}
          </p>
        </div>
      )}

      {(sp.err || sp.ok || sp.notice === "already_final") && (
        <Banner tone={sp.err ? "danger" : sp.notice ? "warn" : "success"}>
          {sp.err ? refusal(sp.err) : sp.notice === "already_final" ? "This report was already released." : sp.ok === "0" ? "No result values changed." : sp.ok === "resumed" ? "Order taken off hold. The ordering clinician was told." : (/^\d+$/.test(sp.ok ?? "") ? `Saved ${sp.ok} result${sp.ok === "1" ? "" : "s"} to the draft.` : "Draft results saved.")}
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

      {!resultError && flaggedAnalytes.length > 0 && (
        <CriticalAckBanner
          orderId={orderId}
          flaggedAnalytes={flaggedAnalytes}
          released={released}
          reportId={reportId}
          alertStatus={alertStatus}
        />
      )}

      {content && !resultError && (hasReportArtifact || content.collected_at || content.issued_at || content.specimen_type) && (
        <SectionCard title="Report details" titleId="lab-report-details-heading">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            {[
              ["Specimen", content.specimen_type?.replaceAll("_", " ")],
              ["Collected", content.collected_at && formatLabReportDate(content.collected_at)],
              ["Issued", content.issued_at && formatLabReportDate(content.issued_at)],
            ].map(([label, value]) => value && <div key={label}><dt className="font-semibold text-ink">{label}</dt><dd className="text-ink-2">{value}</dd></div>)}
          </dl>
          {content.conclusion?.trim() && <div className="mt-4">
            <h3 className="font-semibold text-ink">Laboratory conclusion</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-2">{content.conclusion}</p>
          </div>}
          {content.attachments.length > 0 && <ul className="mt-4 space-y-2" aria-label="Report attachments">
            {content.attachments.map((file) => <li key={file.id}>
              <form action={openLabAttachment}>
                <input type="hidden" name="orderId" value={orderId} />
                <input type="hidden" name="attachmentId" value={file.id} />
                <span className="mr-3 break-words text-sm text-ink">{file.title || "Report attachment"}</span>
                <SubmitButton className="print:hidden text-sm font-semibold text-accent-ink underline">Open attachment</SubmitButton>
              </form>
            </li>)}
          </ul>}
        </SectionCard>
      )}

      <SectionCard
        title={released ? "Released results" : editResults ? "Enter results" : "Saved results"}
        titleId="analyte-results-heading"
        description={released ? "This signed report is read-only." : editResults
          ? "Enter a value for each measurement you have. Save your draft before reviewing it."
          : "Review the saved values, units, and flags below."}
        noPadding
      >
        {resultError ? <div className="p-4"><Banner tone="danger">Results could not be loaded. {refusal(resultError)}</Banner>
          <Link href={`/lab/${orderId}`} className="text-sm font-semibold text-accent-ink underline">Try again</Link></div>
          : editResults && rows.length > 0 ? (
          <form action={saveResults}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="reportId" value={reportId} />
            <div className="divide-y divide-line">
              {rows.map((c) => {
                const code = c.component_code;
                const name = names.get(code) ?? code;
                const matches = saved.filter(result => result.code === code && (!result.code_system || result.code_system === c.component_system));
                const prior = matches[0];
                const unit = prior?.unit ?? c.default_unit ?? "";
                const range = rangeFor(code, unit);
                const options = valueSets.get(code) ?? [];
                const fieldId = `lab-value-${code}`;

                const priorOption = options.find(opt => opt.answer_system === prior?.value_codeable_system && opt.answer_code === prior?.value_codeable_code);
                if (prior && (matches.length > 1 || !canEditSavedResult(prior, options.length ? "coded" : "quantity") || (options.length && !priorOption))) {
                  return <div key={code} className="space-y-2 p-4"><p className="font-semibold text-ink">{name}</p>
                    {matches.map((result, index) => <p key={result.id ?? index} className="text-sm text-ink-2">Saved result · {savedResultValue(result)} {result.unit}</p>)}
                    <p className="text-sm text-ink-3">Review the saved observation in its original format.</p></div>;
                }
                return (
                  <div key={code} className="grid gap-3 p-4 sm:grid-cols-3 sm:items-center">
                    <label htmlFor={fieldId} className="break-words font-semibold text-ink">{name}
                      {c.required_for_structured_release && <span className="ml-2 text-xs text-ink-2">Required for release</span>}
                      <span className="block font-mono text-xs font-normal text-ink-3">{code}</span>
                    </label>
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {options.length > 0 ? (
                        <select id={fieldId} aria-label={`Value for ${code} (${name})`}
                          name={`c:|${c.component_system}|${code}|${encodeURIComponent(name)}`}
                          defaultValue={priorOption ? `${priorOption.answer_system}|${priorOption.answer_code}|${priorOption.answer_display}` : ""} aria-describedby={`lab-context-${code}`}
                          className="w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink">
                          <option value="">Select a finding</option>
                          {options.map((opt) => <option key={`${opt.answer_system}|${opt.answer_code}`}
                            value={`${opt.answer_system}|${opt.answer_code}|${opt.answer_display}`}>{opt.answer_display}</option>)}
                        </select>
                      ) : (
                        <input id={fieldId} aria-label={`Value for ${code} (${name})`}
                          name={`v:|${c.component_system}|${code}|${encodeURIComponent(name)}|${unit}|${range?.low ?? ""}|${range?.high ?? ""}`}
                          defaultValue={prior?.value_quantity ?? ""} inputMode="decimal" aria-describedby={`lab-context-${code}`}
                          // Mirrors buildObservations: the browser names the field instead of the server clearing every value.
                          pattern="\s*-?\d+(\.\d+)?\s*" title={`Enter a number only; the unit is ${unit || "fixed"}.`}
                          className="min-w-0 max-w-full flex-1 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 font-mono text-sm tabular-nums text-ink" />
                      )}
                      {unit && <span className="min-w-14 shrink-0 text-sm text-ink-2">{unit}</span>}
                    </div>
                    <div id={`lab-context-${code}`} className="space-y-1 text-sm text-ink-2">
                      <p>{prior ? `Saved range · ${savedRange(prior)}` : range ? `Catalog range ${range.low ?? "—"}–${range.high ?? "—"} ${range.unit ?? ""}` : "Reference range unavailable"}</p>
                      {prior?.interpretation && <p>Saved flag <ResultFlag flag={prior.interpretation} /></p>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t border-line p-4 print:hidden">
              <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg">Save draft results</SubmitButton>
              {reportId && (saved.length > 0 || (content?.attachments.length ?? 0) > 0) && <Link className="text-sm font-semibold text-accent-ink underline" href={`/lab/${orderId}?view=review`}>Review saved results</Link>}
            </div>
          </form>
        ) : saved.length === 0 ? (
          missingReleasedPayload ? (
            <div className="p-4"><Banner tone="danger">This report was released without a readable result or attachment. Contact the laboratory to verify the original report.</Banner></div>
          ) : (
            <EmptyState icon={<FlaskConical aria-hidden="true" />} title={editResults ? "No measurements configured for this order" : hasReportArtifact ? "No structured measurements" : "No saved results available"}
              description={editResults ? "Check the order and catalog setup with your laboratory lead." : hasReportArtifact ? "The recorded conclusion or attachment is listed above." : "This report has no saved values available to display."} />
          )
        ) : (
          <dl className="divide-y divide-line">
            {saved.map((result, index) => {
              return (
                <div key={result.id ?? index} className="grid gap-2 p-4 sm:grid-cols-3 sm:items-center">
                  <dt className="min-w-0 break-words font-semibold text-ink">{result.code_display ?? names.get(result.code ?? "") ?? result.code ?? "Uncoded observation"}
                    <span className="block font-mono text-xs font-normal text-ink-3">{result.code}</span>
                  </dt>
                  <dd className="min-w-0 break-words font-mono text-sm font-semibold tabular-nums text-ink">
                    {savedResultValue(result)} {result.unit}
                  </dd>
                  <dd className="space-y-1 text-sm text-ink-2">
                    <p>{savedRange(result)}</p>
                    {result.note && <p className="whitespace-pre-wrap">{result.note}</p>}
                    {result.status === "entered-in-error" && <p>Entered in error</p>}
                    {result.interpretation && <ResultFlag flag={result.interpretation} critical={result.interpretation === "A" && result.interpretation_overridden === true} />}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </SectionCard>

      {editResults && !resultError && !rows.length && reportId && (saved.length > 0 || (content?.attachments.length ?? 0) > 0) &&
        <Link className="print:hidden text-sm font-semibold text-accent-ink underline" href={`/lab/${orderId}?view=review`}>Review saved results</Link>}
      {reviewing && <Link className="print:hidden text-sm font-semibold text-accent-ink underline" href={`/lab/${orderId}`}>Return to result entry</Link>}
      {reviewing && !resultError && (saved.some(result => result.status !== "entered-in-error") || (content?.attachments.length ?? 0) > 0) && reportId && (
        <SectionCard
          title="Sign and release report"
          titleId="sign-release-heading"
          description={missingRequired.length ? "Complete the required panel measurements before release." : "Confirm your password to release the saved report to the patient and ordering clinician."}
          className="print:hidden"
        >
          {missingRequired.length > 0 ? (
            <Banner tone="warn">Required measurement{missingRequired.length === 1 ? "" : "s"} missing: {missingRequired.map(row => names.get(row.component_code) ?? row.component_code).join(", ")}.</Banner>
          ) : <form action={releaseReport} className="max-w-xl">
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="reportId" value={reportId} />
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 basis-56 flex-1">
                <label htmlFor="release-password" className="mb-1 block text-sm text-ink-2">Your password</label>
                <PasswordInput id="release-password"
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
          </form>}
        </SectionCard>
      )}

      {!resultError && !released && (order.status === "active" || order.status === "on-hold") && (
        <SectionCard
          title="Order actions"
          titleId="order-actions-heading"
          description={active ? "Hold this order while awaiting clarification, or reject it with a clinical reason." : "The order is on hold. Resume it to enter results, or reject it with a clinical reason."}
          className="print:hidden"
        >
          <div className="space-y-5">
            {order.status === "on-hold" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-band/40 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Resume order</p>
                <p className="mt-0.5 text-xs text-ink-3">Takes the order off hold so results can be entered, and tells the ordering clinician.</p>
              </div>
              <form action={resumeLabOrder} className="shrink-0">
                <input type="hidden" name="orderId" value={orderId} />
                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hover">
                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Resume order</span>
                </SubmitButton>
              </form>
            </div>}
            {active && <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-band/40 px-4 py-3">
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
            </div>}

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
                  className="min-w-0 basis-56 flex-1 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4"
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
