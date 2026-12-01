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
import { PrintButton } from "@/components/print-button";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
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
  tone: "normal" | "warn" | "critical";
} {
  const code = (raw ?? "").trim().toUpperCase();
  if (code === "LL" || code === "HH" || code === "CRITICAL") {
    return { label: code === "LL" ? "Critical Low" : code === "HH" ? "Critical High" : "Critical", tone: "critical" };
  }
  if (code === "H" || code === "HIGH") return { label: "High", tone: "warn" };
  if (code === "L" || code === "LOW") return { label: "Low", tone: "warn" };
  if (code === "A" || code === "ABNORMAL") return { label: "Abnormal", tone: "warn" };
  return { label: "Normal", tone: "normal" };
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  let loadError: string | null = null;

  if (patient) {
    const [reportsRes, obsRes, attachRes, timelineRes] = await Promise.all([
      supabase
        .from("diagnostic_reports")
        .select(
          "id, organization_id, status, code_code, code_display, effective_time, issued_at, created_at",
        )
        .eq("patient_id", patient.id)
        .neq("status", "entered-in-error")
        .order("issued_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("observations")
        .select(
          "id, diagnostic_report_id, code_code, code_display, value_quantity, value_unit, value_string, value_codeable_display, reference_range_low, reference_range_high, reference_range_unit, interpretation, effective_time",
        )
        .eq("patient_id", patient.id)
        .not("diagnostic_report_id", "is", null)
        .neq("status", "entered-in-error")
        .order("created_at", { ascending: true })
        .limit(400),
      supabase
        .from("attachments")
        .select("id, diagnostic_report_id, title, mime, size_bytes, created_at")
        .eq("patient_id", patient.id)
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
    observations = (obsRes.data ?? []) as ObservationRow[];
    attachments = (attachRes.data ?? []) as AttachmentRow[];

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
  const abnormalCount = observations.filter((o) => {
    const f = interpretFlag(o.interpretation);
    return f.tone === "warn";
  }).length;

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Diagnostics"
        title="Lab Reports"
        subtitle="Finalized and preliminary diagnostic panels released by participating laboratories, with analyte reference ranges and signed report attachments."
        actions={<PrintButton label="Print lab reports" />}
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}

      {criticalCount > 0 && (
        <Banner tone="danger">
          {criticalCount} critical {criticalCount === 1 ? "analyte flag" : "analyte flags"}{" "}
          detected across your lab reports. Contact your ordering clinician promptly.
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
      ) : reports.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No laboratory reports yet"
            description="When a participating lab releases finalized test results under your Wumi record, every panel and analyte will appear here."
          />
        </SectionCard>
      ) : (
        <MotionEnter>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Released reports</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
                {reports.length}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Out-of-range analytes</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-warn">
                {abnormalCount}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Critical flags</p>
              <p
                className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                  criticalCount > 0 ? "text-danger" : "text-ink"
                }`}
              >
                {criticalCount}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {reports.map((report, index) => {
              const analytes = obsByReport.get(report.id) ?? [];
              const files = attachByReport.get(report.id) ?? [];
              const labName = labFacilityByReportId.get(report.id) ?? "Participating Laboratory";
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
                          {report.code_display || report.code_code || "Diagnostic Panel"}
                        </h2>
                        <StatusBadge status={report.status} />
                        {hasCritical ? (
                          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-danger">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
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
                          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{labName}</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatTimestamp(report.issued_at ?? report.effective_time ?? report.created_at)}
                        </span>
                        <span className="font-mono tabular-nums">
                          {analytes.length} {analytes.length === 1 ? "analyte" : "analytes"}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180 print:hidden"
                      aria-hidden="true"
                    />
                  </summary>

                  <div className="space-y-4 border-t border-line p-5">
                    {conclusion && (
                      <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-4 py-3 text-xs leading-relaxed text-ink-2">
                        <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                          Lab conclusion
                        </p>
                        <p>{conclusion}</p>
                      </div>
                    )}

                    {analytes.length > 0 ? (
                      <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-line">
                        <table className="w-full border-collapse text-left text-xs">
                          <caption className="sr-only">
                            Analytes for {report.code_display || "diagnostic report"}
                          </caption>
                          <thead>
                            <tr className="border-b border-line bg-band/30 font-mono text-[10px] uppercase tracking-wider text-ink-3">
                              <th scope="col" className="px-4 py-2.5 font-semibold">
                                Analyte
                              </th>
                              <th scope="col" className="px-4 py-2.5 font-semibold">
                                Result
                              </th>
                              <th scope="col" className="px-4 py-2.5 font-semibold">
                                Reference Range
                              </th>
                              <th scope="col" className="px-4 py-2.5 font-semibold">
                                Flag
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {analytes.map((obs) => {
                              const flag = interpretFlag(obs.interpretation);
                              const valStr =
                                obs.value_quantity != null
                                  ? `${obs.value_quantity}${obs.value_unit ? ` ${obs.value_unit}` : ""}`
                                  : obs.value_string ??
                                    obs.value_codeable_display ??
                                    "—";
                              const refStr =
                                obs.reference_range_low != null &&
                                obs.reference_range_high != null
                                  ? `${obs.reference_range_low}–${obs.reference_range_high}${
                                      obs.reference_range_unit || obs.value_unit
                                        ? ` ${obs.reference_range_unit || obs.value_unit}`
                                        : ""
                                    }`
                                  : "—";

                              return (
                                <tr key={obs.id} className="hover:bg-hover/40">
                                  <td className="px-4 py-2.5 font-medium text-ink">
                                    {obs.code_display || obs.code_code || "Analyte"}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-ink">
                                    {valStr}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono tabular-nums text-ink-3">
                                    {refStr}
                                  </td>
                                  <td className="px-4 py-2.5">
                                    <span
                                      className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                        flag.tone === "critical"
                                          ? "border-danger/40 bg-danger-surface text-danger"
                                          : flag.tone === "warn"
                                            ? "border-warn/40 bg-warn-surface text-warn"
                                            : "border-success/35 bg-success-surface text-success"
                                      }`}
                                    >
                                      {flag.label}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-3">
                        No structured analyte rows attached to this panel.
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
                              <Paperclip className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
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
                    <FileText className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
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
