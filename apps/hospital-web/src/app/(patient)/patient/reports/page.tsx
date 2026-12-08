import {
  AlertTriangle,
  Building2,
  ChevronDown,
  FileText,
  FlaskConical,
  Paperclip,
} from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatTimestamp,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { LabReportPrint } from "@/components/patient/lab-report-print";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { savedRange, savedResultValue, type LabObservation } from "@/lib/lab-report";
import { createServerSupabase } from "@/lib/supabase/server";
import { openReportAttachment } from "./actions";

export const instant = false;

type DiagnosticReportRow = {
  id: string;
  organization_id: string | null;
  status: string;
  code_code: string | null;
  code_display: string | null;
  effective_time: string | null;
  collected_at: string | null;
  specimen_type: string | null;
  issued_at: string | null;
  created_at: string;
};

type ObservationRow = {
  id: string;
  diagnostic_report_id: string | null;
  code_code: string | null;
  code_display: string | null;
  value_quantity: number | null;
  value_unit: string | null;
  value_string: string | null;
  value_integer: number | null;
  value_boolean: boolean | null;
  value_codeable_code: string | null;
  value_codeable_display: string | null;
  reference_range_low: number | null;
  reference_range_high: number | null;
  reference_range_unit: string | null;
  interpretation: string | null;
  effective_time: string | null;
};

type AttachmentRow = {
  id: string;
  diagnostic_report_id: string | null;
  title: string | null;
  mime: string | null;
  size_bytes: number | null;
  created_at: string;
};

type TimelineLabEvent = {
  id: string;
  facility_name?: string | null;
  details?: Record<string, unknown> | null;
};

function interpretFlag(raw: string | null | undefined): {
  label: string;
  tone: "normal" | "warn" | "critical" | "unknown";
} {
  const code = (raw ?? "").trim().toUpperCase();
  if (["LL", "HH", "AA", "CRIT", "CRITICAL"].includes(code)) {
    return {
      label:
        code === "LL"
          ? "Critical Low"
          : code === "HH"
            ? "Critical High"
            : "Critical",
      tone: "critical",
    };
  }
  if (code === "H" || code === "HIGH") return { label: "High", tone: "warn" };
  if (code === "L" || code === "LOW") return { label: "Low", tone: "warn" };
  if (code === "A" || code === "ABNORMAL")
    return { label: "Abnormal", tone: "warn" };
  if (code === "N" || code === "NORMAL")
    return { label: "Normal", tone: "normal" };
  return { label: raw?.trim() || "No flag supplied", tone: "unknown" };
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readPages<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const rows: T[] = [];
  const size = 250;
  for (let from = 0; ; from += size) {
    const { data, error } = await read(from, from + size - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < size) return rows;
  }
}

export default async function PatientReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let reports: DiagnosticReportRow[] = [];
  let observations: ObservationRow[] = [];
  let attachments: AttachmentRow[] = [];
  const labFacilityByReportId = new Map<string, string>();
  const labConclusionByReportId = new Map<string, string>();
  let obsUnavailable = false;
  let filesUnavailable = false;
  let loadError: string | null = null;

  if (patient) {
    const [reportsRes, standaloneRes, timelineRes] = await Promise.all([
      supabase
        .from("diagnostic_reports")
        .select(
          "id, organization_id, status, code_code, code_display, effective_time, collected_at, specimen_type, issued_at, created_at",
        )
        .eq("patient_id", patient.id)
        .in("status", ["final", "amended", "corrected", "appended"])
        .order("issued_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("attachments")
        .select("id, diagnostic_report_id, title, mime, size_bytes, created_at")
        .eq("patient_id", patient.id)
        .is("diagnostic_report_id", null)
        .eq("status", "current")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.rpc("api_get_patient_longitudinal_timeline", {
        p_patient_id: patient.id,
        p_organization_id: null,
        p_categories: ["labs"],
        p_limit: 50,
        p_offset: 0,
      }),
    ]);

    if (reportsRes.error) {
      loadError = reportsRes.error.message;
    } else {
      reports = (reportsRes.data ?? []) as DiagnosticReportRow[];
    }
    attachments = (standaloneRes.data ?? []) as AttachmentRow[];
    filesUnavailable = Boolean(standaloneRes.error);
    const reportIds = reports.map((report) => report.id);
    if (reportIds.length) {
      const [obsResult, fileResult] = await Promise.all([
        readPages<ObservationRow>((from, to) =>
          supabase
            .from("observations")
            .select(
              "id, diagnostic_report_id, code_code, code_display, value_quantity, value_unit, value_string, value_integer, value_boolean, value_codeable_code, value_codeable_display, reference_range_low, reference_range_high, reference_range_unit, interpretation, effective_time",
            )
            .eq("patient_id", patient.id)
            .in("diagnostic_report_id", reportIds)
            .in("status", ["final", "amended", "corrected"])
            .order("created_at")
            .order("id")
            .range(from, to),
        ),
        readPages<AttachmentRow>((from, to) =>
          supabase
            .from("attachments")
            .select(
              "id, diagnostic_report_id, title, mime, size_bytes, created_at",
            )
            .eq("patient_id", patient.id)
            .in("diagnostic_report_id", reportIds)
            .eq("status", "current")
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        ),
      ]);
      obsUnavailable = obsResult === null;
      filesUnavailable ||= fileResult === null;
      observations = obsResult ?? [];
      attachments.push(...(fileResult ?? []));
    }
    const tlPayload = (timelineRes.data ?? null) as {
      events?: TimelineLabEvent[];
    } | null;
    if (Array.isArray(tlPayload?.events)) {
      for (const ev of tlPayload.events) {
        if (ev.id && ev.facility_name) {
          labFacilityByReportId.set(ev.id, ev.facility_name);
        }
        const conclusion = ev.details?.conclusion;
        if (ev.id && typeof conclusion === "string" && conclusion.trim()) {
          labConclusionByReportId.set(ev.id, conclusion.trim());
        }
      }
    }
  }

  // D108: say what a correction changed, when and why, instead of a bare "Corrected" badge.
  type Correction = { report_id: string; seq: number; kind: string; amended_at: string; lab: string | null; reason: string | null;
    changes: { display?: string | null; unit?: string | null; prior_value?: string | null; new_value?: string | null }[] | null };
  const correctedIds = reports.filter((r) => r.status === "amended" || r.status === "corrected").map((r) => r.id);
  const correctionsByReport = new Map<string, Correction[]>();
  if (correctedIds.length) {
    const { data } = await supabase.rpc("api_list_report_corrections", { p_report_ids: correctedIds });
    for (const c of ((data as { corrections?: Correction[] } | null)?.corrections ?? [])) {
      correctionsByReport.set(c.report_id, [...(correctionsByReport.get(c.report_id) ?? []), c]);
    }
  }

  const obsByReport = new Map<string, ObservationRow[]>();
  for (const o of observations) {
    if (!o.diagnostic_report_id) continue;
    const list = obsByReport.get(o.diagnostic_report_id) ?? [];
    list.push(o);
    obsByReport.set(o.diagnostic_report_id, list);
  }

  const attachByReport = new Map<string, AttachmentRow[]>();
  const standaloneAttachments: AttachmentRow[] = [];
  for (const a of attachments) {
    if (a.diagnostic_report_id) {
      const list = attachByReport.get(a.diagnostic_report_id) ?? [];
      list.push(a);
      attachByReport.set(a.diagnostic_report_id, list);
    } else {
      standaloneAttachments.push(a);
    }
  }

  const criticalCount = observations.filter((o) => {
    const f = interpretFlag(o.interpretation);
    return f.tone === "critical";
  }).length;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Lab Reports"
        subtitle="Open a released report to see each result, its reference range and any flags supplied by your laboratory."
        actions={
          reports.length > 0 && !obsUnavailable ? <LabReportPrint /> : undefined
        }
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}

      {obsUnavailable && (
        <Banner tone="warn">
          Individual test results could not be loaded. Refresh to try again.
        </Banner>
      )}
      {filesUnavailable && (
        <Banner tone="warn">
          Report documents could not be loaded. Refresh to try again.
        </Banner>
      )}
      {criticalCount > 0 && (
        <Banner tone="danger">
          {criticalCount} critical{" "}
          {criticalCount === 1 ? "analyte flag" : "analyte flags"} detected
          across your lab reports. Contact your ordering clinician promptly.
        </Banner>
      )}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to view released diagnostic reports."
            actionHref="/patient/profile"
            actionLabel="Go to Profile & Claim"
          />
        </SectionCard>
      ) : loadError ? null : reports.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No laboratory reports yet"
            description="When a participating lab releases finalized test results under your Wumi record, every panel and analyte will appear here."
          />
        </SectionCard>
      ) : (
        <MotionEnter>
          <div className="space-y-4">
            {reports.map((report, index) => {
              const analytes = obsByReport.get(report.id) ?? [];
              const files = attachByReport.get(report.id) ?? [];
              const labName =
                labFacilityByReportId.get(report.id) ??
                "Laboratory name unavailable";
              const conclusion = labConclusionByReportId.get(report.id);
              const hasCritical = analytes.some(
                (o) => interpretFlag(o.interpretation).tone === "critical",
              );
              const hasAbnormal = analytes.some(
                (o) => interpretFlag(o.interpretation).tone === "warn",
              );

              return (
                <details
                  key={report.id}
                  data-lab-report
                  open={index === 0}
                  className="group overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]"
                >
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-band/40 px-5 py-4 transition-colors hover:bg-hover/60">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FlaskConical
                          className="h-4 w-4 shrink-0 text-tide"
                          aria-hidden="true"
                        />
                        <h2 className="text-sm font-semibold text-ink">
                          {report.code_display ||
                            report.code_code ||
                            "Diagnostic Panel"}
                        </h2>
                        <StatusBadge status={report.status} />
                        {hasCritical ? (
                          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-danger">
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>Critical</span>
                          </span>
                        ) : hasAbnormal ? (
                          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-warn">
                            <span>Abnormal flag</span>
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                        <span className="inline-flex items-center gap-1">
                          <Building2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{labName}</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          {report.issued_at ? `Issued ${formatTimestamp(report.issued_at)}` : "Issue time unavailable"}
                        </span>
                        <span className="font-mono tabular-nums">
                          {obsUnavailable
                            ? "Results unavailable"
                            : `${analytes.length} ${analytes.length === 1 ? "result" : "results"}`}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180 print:hidden"
                      aria-hidden="true"
                    />
                  </summary>

                  <div className="space-y-4 border-t border-line p-5">
                    {(correctionsByReport.get(report.id) ?? []).map((c) => (
                      <div key={c.seq} className="space-y-1 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-4 py-3 text-sm text-ink-2">
                        <p className="font-semibold text-ink">
                          {c.kind === "corrected" ? "Corrected" : "Updated"} by {c.lab ?? "the laboratory"} on {formatTimestamp(c.amended_at)}
                        </p>
                        {(c.changes ?? []).map((ch, i) => (
                          <p key={i} className="tabular-nums">
                            {ch.display ?? "Result"} changed from {ch.prior_value ?? "—"} to {ch.new_value ?? "—"}{ch.unit ? ` ${ch.unit}` : ""}.
                          </p>
                        ))}
                        {c.reason && <p>Reason given by the laboratory: {c.reason}</p>}
                      </div>
                    ))}
                    {(report.collected_at || report.specimen_type) && (
                      <dl className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-3">
                        {report.collected_at && <div><dt className="font-semibold">Collected</dt><dd>{formatTimestamp(report.collected_at)}</dd></div>}
                        {report.specimen_type && <div><dt className="font-semibold">Specimen</dt><dd>{report.specimen_type.replaceAll("_", " ")}</dd></div>}
                      </dl>
                    )}
                    {conclusion && (
                      <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-4 py-3 text-xs leading-relaxed text-ink-2">
                        <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                          Lab conclusion
                        </p>
                        <p>{conclusion}</p>
                      </div>
                    )}

                    {analytes.length > 0 ? (
                      <ul
                        aria-label="Test results"
                        className="divide-y divide-line rounded-[var(--radius-sm)] border border-line"
                      >
                        {analytes.map((obs) => {
                          const flag = interpretFlag(obs.interpretation);
                          const result: LabObservation = {
                            code: obs.code_code,
                            code_display: obs.code_display,
                            value_quantity: obs.value_quantity,
                            value_string: obs.value_string,
                            value_integer: obs.value_integer,
                            value_boolean: obs.value_boolean,
                            value_codeable_code: obs.value_codeable_code,
                            value_codeable_display: obs.value_codeable_display,
                            unit: obs.value_unit,
                            interpretation: obs.interpretation,
                            range_low: obs.reference_range_low,
                            range_high: obs.reference_range_high,
                            range_unit: obs.reference_range_unit,
                          };
                          const value = savedResultValue(result);
                          const valStr = obs.value_quantity !== null && obs.value_unit ? `${value} ${obs.value_unit}` : value;
                          const refStr = savedRange(result);
                          return (
                            <li
                              key={obs.id}
                              className="grid gap-2 px-4 py-3 sm:grid-cols-3 sm:items-baseline"
                            >
                              <h3 className="break-words text-sm font-semibold text-ink">
                                {obs.code_display || obs.code_code || "Test"}
                              </h3>
                              <div>
                                <p className="text-base font-semibold tabular-nums text-ink">
                                  {valStr}
                                </p>
                                <p className="text-xs text-ink-2">
                                  Reference range {refStr}
                                </p>
                              </div>
                              <span
                                className={
                                  flag.tone === "critical"
                                    ? "text-sm font-semibold text-danger"
                                    : flag.tone === "warn"
                                      ? "text-sm font-semibold text-warn"
                                      : flag.tone === "normal"
                                        ? "text-sm text-success"
                                        : "text-sm text-ink-3"
                                }
                              >
                                {flag.label}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-xs text-ink-3">
                        {obsUnavailable || filesUnavailable
                          ? "Some report content could not be loaded."
                          : conclusion || files.length > 0
                            ? "This report was issued as a conclusion or attachment."
                            : "The laboratory released this report without readable results or attachments. Contact the laboratory for the report."}
                      </p>
                    )}

                    {files.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
                        {files.map((file) => (
                          <form key={file.id} action={openReportAttachment}>
                            <input
                              type="hidden"
                              name="attachmentId"
                              value={file.id}
                            />
                            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">
                              <Paperclip
                                className="h-3.5 w-3.5 text-tide"
                                aria-hidden="true"
                              />
                              <span>{file.title || "Report PDF"}</span>
                              {file.size_bytes ? (
                                <span className="font-mono text-[10px] text-ink-4">
                                  ({formatBytes(file.size_bytes)})
                                </span>
                              ) : null}
                            </SubmitButton>
                          </form>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </MotionEnter>
      )}

      {standaloneAttachments.length > 0 && (
        <MotionEnter delayMs={80}>
          <SectionCard
            title="Other clinical documents"
            titleId="standalone-attachments-heading"
            description="Uploaded PDFs and diagnostic scans attached directly to your record."
          >
            <div className="flex flex-wrap gap-2">
              {standaloneAttachments.map((file) => (
                <form key={file.id} action={openReportAttachment}>
                  <input type="hidden" name="attachmentId" value={file.id} />
                  <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-xs font-medium text-ink hover:bg-hover">
                    <FileText
                      className="h-3.5 w-3.5 text-tide"
                      aria-hidden="true"
                    />
                    <span>{file.title || "Attached document"}</span>
                    <span className="font-mono text-[10px] text-ink-3">
                      {formatTimestamp(file.created_at).slice(0, 10)}
                    </span>
                  </SubmitButton>
                </form>
              ))}
            </div>
          </SectionCard>
        </MotionEnter>
      )}
    </div>
  );
}
