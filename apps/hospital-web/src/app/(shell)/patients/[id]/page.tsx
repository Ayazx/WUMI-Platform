import { formatTimestamp } from "@/lib/clinic-time";
import { encounterClassLabel } from "@/lib/encounter-class";
import { RoomingReadings } from "../../queue/rooming/readings";
import type { RoomingRecord } from "../../queue/rooming/measurements";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { ABNORMAL_FLAGS, CRITICAL_FLAGS, FLAG_LABELS, ResultFlag } from "@/components/ui/result-flag";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { staffExportFormat } from "@/lib/record-export";
import { readFacilities, selectedFacility } from "@/lib/facility-context";
import { PatientReportedHistoryPanel } from "@/components/patient-reported-history-panel";
import { isUnreachable, refusal } from "@/lib/errors";
import { ReviewVisitSignature } from "@/components/review-visit-signature";
import { ChartSections } from "@/components/chart-sections";
import { ChartLabOrder } from "@/components/chart-lab-order";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { CopyButton } from "@/components/ui/copy-button";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  CareMessagesThread,
  type CareMessageRecord,
} from "@/components/care-messages-thread";
import { CarePlanModal } from "@/components/care-plan-modal";
import {
  CarePlansPanel,
  type CarePlanRecord,
} from "@/components/care-plans-panel";
import { CertificateModal } from "@/components/certificate-modal";
import {
  CertificatesPanel,
  type CertificateRecord,
} from "@/components/certificates-panel";
import { ClinicalReferralModal } from "@/components/clinical-referral-modal";
import { ConsentBreakGlassModal } from "@/components/consent-breakglass-modal";
import { ImmunizationModal } from "@/components/immunization-modal";
import {
  ImmunizationsPanel,
  type ImmunizationRecord,
} from "@/components/immunizations-panel";
import {
  PatientTimeline,
  type TimelineEvent,
} from "@/components/patient-timeline";
import { PrescriptionSafetyPreview } from "@/components/prescription-safety-preview";
import type { PrescriptionRefillItem } from "@/components/patient/patient-refills-and-adherence";
import { PrintButton } from "@/components/print-button";
import { RefillRequestsPanel } from "@/components/refill-requests-panel";
import { ConsultationEditor } from "@/components/consultation-editor";
import { ConsultationDiagnosis, type DiagnosisEntry } from "@/components/consultation-diagnosis";
import { diagnosisSystemLabel, ICD10_SYSTEM } from "@/lib/diagnosis-codes.mjs";
import { readConsultationDocument } from "@/lib/consultation";
import {
  VitalsTrendStrip,
  type RawObservation,
} from "@/components/vitals-trend-strip";
import {
  addDiagnosis,
  searchDiagnosisCodes,
  withdrawDiagnosis,
  createCarePlan,
  createClinicalReferral,
  createOrder,
  finalizeEncounter,
  issueMedicalCertificate,
  markCareMessagesRead,
  prescribe,
  recordImmunization,
  recordVitals,
  requestPatientConsent,
  reviewPrescriptionRefill,
  revokeMedicalCertificate,
  saveEncounter,
  sendCareMessage,
  triggerBreakGlass,
  updateCarePlan,
} from "./actions";

export const instant = false;

type FacilityOption = { id: string; name: string };

function normalizeFacilities(raw: unknown): FacilityOption[] {
  const list = Array.isArray(raw)
    ? raw
    : raw &&
        typeof raw === "object" &&
        Array.isArray((raw as { facilities?: unknown }).facilities)
      ? (raw as { facilities: unknown[] }).facilities
      : [];
  const out: FacilityOption[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const fid = String(row.id ?? row.facility_id ?? "").trim();
    const name = String(row.name ?? "").trim();
    if (fid && name) out.push({ id: fid, name });
  }
  return out;
}

type Summary = {
  access?: Record<string, unknown>;
  summary?: {
    allergies?: Record<string, string>[];
    active_problems?: Record<string, string>[];
    current_medications?: Record<string, string>[];
    recent_results?: Record<string, unknown>[];
    observations?: Record<string, unknown>[];
    vitals?: Record<string, unknown>[];
  };
  observations?: Record<string, unknown>[];
  timeline?: unknown[];
};

function getInitials(given?: string, family?: string): string {
  const first = (given ?? "").trim().charAt(0).toUpperCase();
  const last = (family ?? "").trim().charAt(0).toUpperCase();
  return `${first}${last}` || "PT";
}

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

const OK_MESSAGES: Record<string, string> = {
  saved: "Encounter saved.",
  encounter: "Encounter saved.",
  signed: "Encounter signed and closed.",
  ordered: "Test ordered — it is now in the lab inbox.",
  prescribed: "Prescription written — it is now in the pharmacy inbox.",
  vitals: "Vitals recorded.",
  diagnosis: "Diagnosis recorded.",
  diagnosis_withdrawn: "Diagnosis withdrawn. The problem list keeps it marked as recorded in error.",
  consent_requested: "Consent request sent to patient.",
  break_glass: "Emergency break-glass access recorded and audited.",
  referral_created: "Specialist referral created and queued.",
};

function formatPatientError(code: string): string {
  if (code === "break_glass_reason_too_short") {
    return "Enter at least 10 characters explaining the clinical emergency. (break_glass_reason_too_short)";
  }
  if (code === "reauth_required") {
    return "Your password was not accepted. Enter your workstation password and try again. (reauth_required)";
  }
  return refusal(code);
}

const VITAL_LOINC_CODES = new Set([
  "8480-6",
  "8462-4",
  "8867-4",
  "8310-5",
  "29463-7",
  "59408-5",
  "2708-6",
]);

function isVitalObservation(row: Record<string, unknown>): boolean {
  const code = String(row.code_code ?? row.code ?? "").trim();
  if (VITAL_LOINC_CODES.has(code)) return true;
  const display = String(
    row.code_display ?? row.display ?? row.title ?? "",
  ).toLowerCase();
  return (
    display.includes("systolic") ||
    display.includes("diastolic") ||
    display.includes("heart rate") ||
    display.includes("pulse") ||
    display.includes("body temperature") ||
    display.includes("body weight") ||
    display.includes("spo2") ||
    display.includes("oxygen saturation")
  );
}

function readRowTimestamp(row: Record<string, unknown>): string {
  for (const key of [
    "effective_time",
    "effective_datetime",
    "occurred_at",
    "authored_on",
    "recorded_at",
    "recorded_date",
    "period_start",
    "issued_at",
    "updated_at",
    "created_at",
  ]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function formatObservationDetail(row: Record<string, unknown>): string {
  const parts: string[] = [];
  if (row.value_quantity != null && String(row.value_quantity).trim()) {
    parts.push(
      `${String(row.value_quantity)}${row.value_unit ? ` ${String(row.value_unit)}` : ""}`,
    );
  } else if (typeof row.value_string === "string" && row.value_string.trim()) {
    parts.push(row.value_string.trim());
  }
  if (typeof row.interpretation === "string" && row.interpretation.trim()) {
    parts.push(`Flag: ${row.interpretation.trim()}`);
  }
  if (row.range_low != null && row.range_high != null) {
    parts.push(
      `Ref ${String(row.range_low)}–${String(row.range_high)}${row.range_unit ? ` ${String(row.range_unit)}` : ""}`,
    );
  }
  if (row.is_provisional === true || row.status === "preliminary") {
    parts.push("Provisional result");
  }
  return parts.join(" · ");
}

function normalizeLongitudinalEvents(raw: unknown): Record<string, unknown>[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Array.isArray((raw as { events?: unknown }).events)
        ? (raw as { events: unknown[] }).events
        : Array.isArray((raw as { items?: unknown }).items)
          ? (raw as { items: unknown[] }).items
          : Array.isArray((raw as { timeline?: unknown }).timeline)
            ? (raw as { timeline: unknown[] }).timeline
            : []
      : [];
  return list.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );
}

function buildTimelineEvents({
  visits,
  rawObservations,
  recentResults,
  currentMedications,
  rawTimeline,
  longitudinalEvents,
  access,
}: {
  visits: {
    id: string;
    status: string;
    period_start: string | null;
    reason: string | null;
    note: string | null;
    assessment: string | null;
    updated_at: string;
  }[];
  rawObservations: RawObservation[];
  recentResults: Record<string, unknown>[];
  currentMedications: Record<string, string>[];
  rawTimeline: unknown[];
  longitudinalEvents: Record<string, unknown>[];
  access: Record<string, unknown>;
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const seenIds = new Set<string>();

  for (const row of longitudinalEvents) {
    const rawType = String(
      row.category ?? row.event_type ?? row.entry_type ?? row.kind ?? "",
    )
      .trim()
      .toLowerCase();
    const resourceId = String(
      row.resource_id ?? row.event_id ?? row.id ?? "",
    ).trim();
    if (!rawType || !resourceId) continue;

    let category: TimelineEvent["category"] | null = null;
    let href: string | undefined;

    if (rawType === "encounter" || rawType === "visit") {
      category = "encounter";
      href = `/visits/${resourceId}`;
    } else if (
      rawType === "vital" ||
      rawType === "vitals" ||
      (rawType === "observation" && isVitalObservation(row))
    ) {
      category = "vital";
    } else if (
      rawType === "lab" ||
      rawType === "lab_order" ||
      rawType === "lab_result" ||
      rawType === "service_request" ||
      rawType === "diagnostic_report" ||
      rawType === "observation"
    ) {
      category = "lab";
    } else if (
      rawType === "rx" ||
      rawType === "medication" ||
      rawType === "medication_request" ||
      rawType === "medication_dispense" ||
      rawType === "dispense"
    ) {
      category = "rx";
    } else if (
      rawType === "consent" ||
      rawType === "break_glass" ||
      rawType === "break_glass_grant"
    ) {
      category = "consent";
    }

    if (!category) continue;
    const key = `${category}:${resourceId}`;
    if (
      seenIds.has(key) ||
      (category === "vital" && seenIds.has(`lab:${resourceId}`)) ||
      (category === "lab" && seenIds.has(`vital:${resourceId}`))
    ) {
      continue;
    }
    seenIds.add(key);

    const detailParts: string[] = [];
    const obsDetail = formatObservationDetail(row);
    if (obsDetail) detailParts.push(obsDetail);
    if (row.is_critical === true || row.critical === true) {
      detailParts.push("Critical result");
    }
    const rawSummary = String(
      row.detail ?? row.summary ?? row.subtitle ?? row.reason ?? "",
    ).trim();
    if (rawSummary && !detailParts.includes(rawSummary)) {
      detailParts.push(rawSummary);
    }

    const fallbackTitle =
      category === "encounter"
        ? "Clinical encounter"
        : category === "vital"
          ? "Vital sign"
          : category === "lab"
            ? rawType === "service_request" || rawType === "lab_order"
              ? "Lab order"
              : "Lab result"
            : category === "rx"
              ? rawType.includes("dispense")
                ? "Medication dispensed"
                : "Prescription"
              : rawType.includes("break_glass")
                ? "Emergency break-glass access"
                : "Consent update";

    events.push({
      id: key,
      category,
      title: String(
        row.title ??
          row.code_display ??
          row.display ??
          row.label ??
          fallbackTitle,
      ),
      detail: detailParts.join(" · "),
      status: String(
        row.status ?? (row.is_critical === true ? "critical" : "recorded"),
      ),
      timestamp: readRowTimestamp(row),
      href,
    });
  }

  for (const v of visits) {
    if (seenIds.has(`encounter:${v.id}`)) continue;
    seenIds.add(`encounter:${v.id}`);
    const separateAssessment = v.assessment && !v.note?.includes(`Assessment: ${v.assessment}`) ? v.assessment : null;
    const detail = [separateAssessment, v.note].filter(Boolean).join(" — ");
    events.push({
      id: `encounter:${v.id}`,
      category: "encounter",
      title: v.reason?.trim() || "Clinical encounter",
      detail: detail || "Ambulatory encounter recorded on patient chart.",
      status: v.status || "in-progress",
      timestamp: v.period_start ?? v.updated_at ?? "",
      href: `/visits/${v.id}`,
    });
  }

  const combinedObservations = [...rawObservations, ...recentResults];
  combinedObservations.forEach((row, index) => {
    if (row.status === "entered-in-error") return;
    const rawId =
      typeof row.id === "string" && row.id.trim() ? row.id.trim() : "";
    const vital = isVitalObservation(row);
    const category = vital ? "vital" : "lab";
    const key = rawId
      ? `${category}:${rawId}`
      : `${category}:idx-${index}-${String(row.code_display ?? row.display ?? "")}-${readRowTimestamp(row)}`;
    if (
      seenIds.has(key) ||
      (rawId && (seenIds.has(`vital:${rawId}`) || seenIds.has(`lab:${rawId}`)))
    ) {
      return;
    }
    seenIds.add(key);

    const title = String(
      row.code_display ??
        row.display ??
        row.title ??
        (vital ? "Vital sign" : "Lab result"),
    );
    const detail = formatObservationDetail(row);
    events.push({
      id: key,
      category,
      title,
      detail:
        detail ||
        (row.kind === "diagnostic_report"
          ? "Diagnostic report posted to record."
          : vital
            ? "Vital sign observation recorded."
            : "Clinical result posted."),
      status: String(row.status ?? "final"),
      timestamp: readRowTimestamp(row),
    });
  });

  currentMedications.forEach((med, index) => {
    if (med.status === "entered-in-error") return;
    const rawId =
      typeof med.id === "string" && med.id.trim() ? med.id.trim() : "";
    const key = rawId ? `rx:${rawId}` : `rx:idx-${index}`;
    if (seenIds.has(key)) return;
    seenIds.add(key);

    const title = String(
      med.medication_code_display ??
        med.code_display ??
        med.display ??
        "Medication",
    );
    const code = med.medication_code_code ?? med.code_code;
    events.push({
      id: key,
      category: "rx",
      title,
      detail: code
        ? `Formulary code ${code}`
        : "Active medication on patient chart.",
      status: med.status || "active",
      timestamp: readRowTimestamp(med),
    });
  });

  for (const item of rawTimeline) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const entryType = String(row.entry_type ?? "").trim();
    const resourceId = String(row.resource_id ?? row.id ?? "").trim();
    if (!entryType || !resourceId) continue;

    if (entryType === "encounter") {
      if (seenIds.has(`encounter:${resourceId}`)) continue;
      seenIds.add(`encounter:${resourceId}`);
      events.push({
        id: `encounter:${resourceId}`,
        category: "encounter",
        title: String(row.title ?? "Clinical encounter"),
        detail: "Historical encounter on longitudinal record.",
        status: String(row.status ?? "finished"),
        timestamp: readRowTimestamp(row),
        href: `/visits/${resourceId}`,
      });
    } else if (entryType === "medication_request") {
      if (seenIds.has(`rx:${resourceId}`)) continue;
      seenIds.add(`rx:${resourceId}`);
      events.push({
        id: `rx:${resourceId}`,
        category: "rx",
        title: String(row.title ?? "Prescription"),
        detail: "Medication request recorded on patient chart.",
        status: String(row.status ?? "active"),
        timestamp: readRowTimestamp(row),
      });
    } else if (
      entryType === "diagnostic_report" ||
      entryType === "observation"
    ) {
      const vital = entryType === "observation" && isVitalObservation(row);
      const category = vital ? "vital" : "lab";
      if (
        seenIds.has(`vital:${resourceId}`) ||
        seenIds.has(`lab:${resourceId}`)
      ) {
        continue;
      }
      seenIds.add(`${category}:${resourceId}`);
      events.push({
        id: `${category}:${resourceId}`,
        category,
        title: String(row.title ?? (vital ? "Vital sign" : "Lab report")),
        detail:
          entryType === "diagnostic_report"
            ? "Diagnostic report on longitudinal record."
            : "Clinical observation recorded.",
        status: String(row.status ?? "final"),
        timestamp: readRowTimestamp(row),
      });
    }
  }

  const posture = String(access.posture ?? "standard");
  const scopesSummary = [
    `Encounters: ${typeof access.consent_encounters === "boolean" ? (access.consent_encounters ? "granted" : "not granted") : "unavailable"}`,
    `Diagnostics: ${typeof access.consent_labs === "boolean" ? (access.consent_labs ? "granted" : "not granted") : "unavailable"}`,
    `Prescriptions: ${typeof access.consent_prescriptions === "boolean" ? (access.consent_prescriptions ? "granted" : "not granted") : "unavailable"}`,
  ].join(" · ");

  events.push({
    id: "consent:posture",
    category: "consent",
    title: `Consent posture: ${posture}`,
    detail: scopesSummary,
    status: access.consent_whole
      ? "whole_consent"
      : access.open_widened
        ? "open_posture"
        : "scoped",
    timestamp: "",
  });

  return events.sort((a, b) => {
    const aMs = a.timestamp ? Date.parse(a.timestamp) : Number.NaN;
    const bMs = b.timestamp ? Date.parse(b.timestamp) : Number.NaN;
    const aValid = Number.isFinite(aMs);
    const bValid = Number.isFinite(bMs);
    if (aValid && bValid) return bMs - aMs;
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  });
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  medication_request: "Prescription",
  service_request: "Order",
  encounter: "Visit",
  observation: "Vital sign",
  condition: "Diagnosis",
  diagnostic_report: "Lab report",
};
const ENTRY_STATUS_LABELS: Record<string, string> = { revoked: "cancelled", "in-progress": "in progress", "entered-in-error": "recorded in error", "on-hold": "on hold", registered: "awaiting results", partial: "provisional", preliminary: "provisional", final: "released" };
function flagRank(flag: unknown): number {
  const f = typeof flag === "string" ? flag.toUpperCase() : "";
  return CRITICAL_FLAGS.has(f) ? 2 : ABNORMAL_FLAGS.has(f) ? 1 : 0;
}

export default async function PatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    ok?: string;
    err?: string;
    mergedFrom?: string;
    visit?: string;
  }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const [activeFacility, memberships] = await Promise.all([selectedFacility(supabase), readFacilities(supabase)]);
  const exportFormat = staffExportFormat(activeFacility?.organization_id, memberships);
  const [
    { data: record, error: recordError },
    { data: summary },
    { data: encounters, error: encountersError },
  ] = await Promise.all([
    supabase.rpc("api_get_patient_record", { p_patient_id: id }),
    activeFacility
      ? supabase.rpc("api_get_clinician_summary", { p_patient_id: id, p_organization_id: activeFacility.organization_id })
      : Promise.resolve({ data: null }),
    supabase.rpc("api_list_patient_encounters", { p_patient_id: id }),
  ]);
  const facilityName = activeFacility?.name ?? "Active facility";
  // Only a hospital runs an emergency department, so only there can a visit be opened as one.
  const atHospital = activeFacility
    ? (await supabase.from("facilities").select("type").eq("id", activeFacility.organization_id).maybeSingle()).data?.type === "hospital"
    : false;
  const dentalHere = activeFacility
    ? (await readDashboardCapabilities(supabase, activeFacility.organization_id))?.dental === true
    : false;

  // A record you cannot read is not an empty record. Showing "0 problems, 0 allergies" to a clinician
  // who has lost access is a lie about the patient, and a dangerous one: it reads as "nothing wrong".
  const accessDenied =
    recordError?.message === "not_authorized" ||
    recordError?.message === "insufficient_authority";
  // A merged duplicate opens its survivor even before access is settled, so a permission request
  // or emergency access is made on the record staff will actually use (Matrix D146).
  if (accessDenied) {
    const { data: root } = await supabase.rpc("patient_root", { p_patient_id: id });
    if (typeof root === "string" && root !== id) redirect(`/patients/${root}?mergedFrom=${id}`);
  }
  if ((recordError && !accessDenied) || (!record && !recordError)) {
    return (
      <section className="space-y-4 rounded-[var(--radius-md)] border border-line bg-raised p-5">
        <h1 className="text-xl font-semibold">The chart could not load</h1>
        <p>
          {recordError && !isUnreachable(recordError.message)
            ? refusal(recordError.message)
            : "Try loading the chart again, or return to your clinical work."}
        </p>
        <div className="flex flex-wrap gap-4">
          <a
            className="font-semibold text-accent-ink underline"
            href={`/patients/${encodeURIComponent(id)}`}
          >
            Try again
          </a>
          <Link href="/worklist" className="text-ink-2 underline">
            Back to my clinical work
          </Link>
        </div>
      </section>
    );
  }
  // Access earned at another facility this clinician works at stays there (FB-D52).
  const fencedHere = Boolean(record && !recordError && activeFacility) && (await supabase.rpc("api_patient_access_at", {
    p_patient_id: id,
    p_organization_id: activeFacility!.organization_id,
  })).data !== true;
  if (recordError || !record || fencedHere) {
    return (
      <div className="max-w-xl rounded-[var(--radius-lg)] border border-line bg-raised p-6 shadow-[var(--lift-sm)]">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-4">
          Record Access
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
          This record is not open to you
        </h1>
        {sp.mergedFrom && (
          <p className="mt-3 text-sm text-ink-2">
            The record you opened ({sp.mergedFrom.slice(0, 8)}…) was merged into this one. Any request applies here.
          </p>
        )}
        {(sp.ok || sp.err) && (
          <p
            role="status"
            className={
              sp.err
                ? "mt-4 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface/60 px-3.5 py-2.5 text-sm text-warn"
                : "mt-4 rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface/50 px-3.5 py-2.5 text-sm text-accent-ink"
            }
          >
            {sp.err
              ? formatPatientError(sp.err)
              : (OK_MESSAGES[sp.ok ?? ""] ?? "Saved.")}
          </p>
        )}
        {/* Deliberately not refusal(): the generic "your role cannot look patients up" copy is about
            the reception lookup, and it would be a lie here. The reason is stated below instead. */}
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-2">
          {fencedHere
            ? `You can open this record at another facility you work at, but not at ${facilityName}. Switch facility to open it there, or request the patient's permission for ${facilityName}.`
            : "Request permission from the patient to view this record. Emergency access is available for a documented clinical emergency."}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          {activeFacility && (
            <ConsentBreakGlassModal
              patientId={id}
              facilityName={facilityName}
              access={{}}
              isLocked
              requestAction={requestPatientConsent}
              breakGlassAction={triggerBreakGlass}
            />
          )}
          <Link
            href="/queue"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink underline-offset-4 hover:underline"
          >
            Back to the queue
          </Link>
        </div>
      </div>
    );
  }

  const patient = (record ?? {}) as Record<string, string> & {
    merged?: boolean;
    requested_id?: string;
  };

  // A merged record resolves to the survivor (ADR-0012). Every other read on this page — summary,
  // encounters, care thread — is keyed by the id in the URL, so the page redirects once rather than
  // showing a survivor's name above a duplicate's empty summary. The banner carries the fact forward.
  if (patient.merged === true && patient.requested_id) {
    redirect(`/patients/${patient.id}?mergedFrom=${patient.requested_id}`);
  }
  const view = (summary ?? {}) as Summary;
  const access = view.access ?? {};
  const grantedCategories = [
    access.consent_encounters && "visits",
    access.consent_labs && "lab results",
    access.consent_prescriptions && "prescriptions",
  ].filter((category): category is string => typeof category === "string");
  const s = view.summary ?? {};
  const visits = (encounters ?? []) as {
    id: string;
    status: string;
    period_start: string | null;
    reason: string | null;
    note: string | null;
    assessment: string | null;
    updated_at: string;
  }[];
  const visitsUnavailable =
    Boolean(encountersError) || !Array.isArray(encounters);
  const openVisits = visits.filter((v) => v.status === "in-progress");
  const draft = sp.visit
    ? openVisits.find((v) => v.id === sp.visit)
    : openVisits.length === 1
      ? openVisits[0]
      : undefined;
  const chooseVisit = !draft && (Boolean(sp.visit) || openVisits.length > 1);
  // Only the visit's own clinician signs it (Matrix D86); colleagues still see and document the visit.
  const draftAuthor = draft
    ? (await supabase.rpc("api_get_encounter_visit", { p_encounter_id: draft.id })).data?.is_author === true
    : false;
  // The pharmacist's decline reason reaches the prescriber on their own visit (Matrix D88).
  const declinedPrescriptions: { id: string; medication: string | null; reason: string | null }[] =
    draftAuthor
      ? (((await supabase.rpc("api_list_declined_prescriptions", { p_encounter_id: draft!.id })).data as
          | { id: string; medication: string | null; reason: string | null }[]
          | null) ?? [])
      : [];

  const [
    writePermissions,
    { data: longitudinalTimelineRaw },
    { data: facilityReferralsRaw },
    { data: carePlansRaw },
    { data: immunizationsRaw },
    { data: certificatesRaw },
    { data: careMessagesRaw },
    { data: patientRefillsRaw },
    { data: thread },
    { data: formulary },
    { data: labFacilitiesRaw },
    { data: pharmacyFacilitiesRaw },
  ] = await Promise.all([
    Promise.all(
      [
        "encounter.write",
        "observation.write",
        "service_request.write",
        "medication_request.write",
      ].map(async (permission) => {
        if (!activeFacility)
          return { permission, granted: false, unavailable: false };
        const { data, error } = await supabase.rpc("api_has_permission", {
          p_permission: permission,
          p_facility_id: activeFacility.organization_id,
        });
        return {
          permission,
          granted: data === true && !error,
          unavailable: Boolean(error),
        };
      }),
    ),
    supabase
      .rpc("api_get_patient_longitudinal_timeline", {
        p_patient_id: id,
        p_organization_id: activeFacility?.id ?? null,
      })
      .then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
    activeFacility?.organization_id
      ? supabase
          .rpc("api_list_facility_referrals", {
            p_facility_id: activeFacility.organization_id,
            p_direction: "all",
            p_status: null,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          )
      : Promise.resolve({ data: null }),
    supabase
      .rpc("api_list_patient_care_plans", {
        p_patient_id: id,
        p_facility_id: activeFacility?.organization_id ?? null,
      })
      .then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
    supabase
      .rpc("api_list_patient_immunizations", {
        p_patient_id: id,
      })
      .then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
    supabase
      .rpc("api_list_patient_certificates", {
        p_patient_id: id,
        p_facility_id: activeFacility?.organization_id ?? null,
      })
      .then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
    activeFacility?.organization_id
      ? supabase
          .rpc("api_list_care_messages", {
            p_patient_id: id,
            p_facility_id: activeFacility.organization_id,
            p_limit: 50,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          )
      : Promise.resolve({ data: [] }),
    activeFacility?.organization_id
      ? supabase
          .rpc("api_list_prescription_refills", {
            p_patient_id: id,
            p_facility_id: activeFacility.organization_id,
            p_status: null,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          )
      : Promise.resolve({ data: [] }),
    ...(draft
      ? [
          supabase.rpc("api_get_care_thread", { p_encounter_id: draft.id }),
          supabase
            .from("codes")
            .select("code, display")
            .eq("system", "urn:wumi:formulary")
            .order("display")
            .limit(60),
          supabase.rpc("api_list_lab_facilities").then(
            (res) => res,
            () => ({ data: null }),
          ),
          supabase.rpc("api_list_pharmacy_facilities").then(
            (res) => res,
            () => ({ data: null }),
          ),
        ]
      : [
          Promise.resolve({ data: null }),
          Promise.resolve({ data: null }),
          Promise.resolve({ data: null }),
          Promise.resolve({ data: null }),
        ]),
  ]);

  const carePlans: CarePlanRecord[] = Array.isArray(carePlansRaw)
    ? (carePlansRaw as CarePlanRecord[])
    : [];
  const immunizations: ImmunizationRecord[] = Array.isArray(immunizationsRaw)
    ? (immunizationsRaw as ImmunizationRecord[])
    : [];
  const certificates: CertificateRecord[] = Array.isArray(certificatesRaw)
    ? (certificatesRaw as CertificateRecord[])
    : [];
  const careMessages: CareMessageRecord[] = Array.isArray(careMessagesRaw)
    ? (careMessagesRaw as CareMessageRecord[])
    : [];
  const patientRefills: PrescriptionRefillItem[] = Array.isArray(
    patientRefillsRaw,
  )
    ? (patientRefillsRaw as PrescriptionRefillItem[])
    : [];
  const canReviewRefills =
    activeFacility?.role === "doctor" || activeFacility?.role === "pharmacist";

  const items =
    (thread as { items?: Record<string, string>[] } | null)?.items ?? [];
  // D108: a corrected lab report on this visit says what changed, when and why.
  const correctedReportIds = items
    .filter((it) => it.entry_type === "diagnostic_report" && (it.status === "corrected" || it.status === "amended"))
    .map((it) => it.resource_id).filter(Boolean);
  const reportCorrections = correctedReportIds.length
    ? ((((await supabase.rpc("api_list_report_corrections", { p_report_ids: correctedReportIds })).data as
        { corrections?: { report_id: string; seq: number; amended_at: string; lab: string | null; reason: string | null;
          changes: { display?: string | null; unit?: string | null; prior_value?: string | null; new_value?: string | null }[] | null }[] } | null)
        ?.corrections) ?? [])
    : [];
  const meds = (formulary ?? []) as { code: string; display: string }[];
  const labFacilities = normalizeFacilities(labFacilitiesRaw);
  const pharmacyFacilities = normalizeFacilities(pharmacyFacilitiesRaw);
  const longitudinalEvents = normalizeLongitudinalEvents(
    longitudinalTimelineRaw,
  );
  const patientReferrals = (
    Array.isArray(facilityReferralsRaw) ? facilityReferralsRaw : []
  ).filter(
    (
      r,
    ): r is {
      id: string;
      patient_id: string;
      target_specialty: string;
      priority: string;
      status: string;
      reason_text: string;
      created_at: string;
    } =>
      Boolean(r) &&
      typeof r === "object" &&
      (r as { patient_id?: string }).patient_id === id,
  );

  const activeAllergies = (s.allergies ?? []).filter(
    (a) => a.status !== "entered-in-error",
  );
  const allergyNames = activeAllergies
    .map((a) => String(a.code_display ?? a.display ?? "").trim())
    .filter(Boolean);
  const activeMedicationNames = (s.current_medications ?? [])
    .filter((m) => m.status !== "entered-in-error")
    .map((m) =>
      String(
        m.medication_code_display ?? m.code_display ?? m.display ?? "",
      ).trim(),
    )
    .filter(Boolean);
  const patientFullName =
    `${patient.given_name ?? ""} ${patient.family_name ?? ""}`.trim() ||
    "Patient";
  const initials = getInitials(patient.given_name, patient.family_name);

  const rawObservations: RawObservation[] = [
    ...(s.observations ?? []),
    ...(s.vitals ?? []),
    ...(view.observations ?? []),
  ];

  const vitalObservations: RawObservation[] = [
    ...rawObservations,
    ...(s.recent_results ?? []),
  ];

  const timelineEvents = buildTimelineEvents({
    visits,
    rawObservations,
    recentResults: s.recent_results ?? [],
    currentMedications: s.current_medications ?? [],
    rawTimeline: view.timeline ?? [],
    longitudinalEvents,
    access,
  });

  // A view-only patient grant reads the chart but cannot save to it (Matrix D133).
  const consentViewOnly = access.can_write === false;
  const canWrite = new Set(
    consentViewOnly ? [] : writePermissions.filter((row) => row.granted).map((row) => row.permission),
  );
  const permissionUnavailable = writePermissions.some((row) => row.unavailable);
  const [consultationRead, diagnosisCatalog, roomingRead, visitDiagnosesRead] = draft && activeFacility && canWrite.has("encounter.write")
    ? await Promise.all([
        supabase.rpc("api_read_consultation", {
          p_encounter_id: draft.id,
          p_organization_id: activeFacility.organization_id,
        }),
        supabase.from("codes").select("code,display,aliases")
          .eq("system", "http://hl7.org/fhir/sid/icd-10").order("display").limit(500),
        supabase.rpc("api_get_consultation_rooming", {
          p_encounter_id: draft.id,
          p_organization_id: activeFacility.organization_id,
        }),
        supabase.rpc("api_list_encounter_diagnoses", { p_encounter_id: draft.id }),
      ])
    : [null, null, null, null];
  const visitDiagnoses = (Array.isArray(visitDiagnosesRead?.data) ? visitDiagnosesRead.data : []) as {
    id: string; code: string | null; display: string | null; system?: string | null;
    alt_codes?: { system: string; code: string }[];
  }[];
  const rooming = roomingRead?.data as RoomingRecord | null;
  // The doctor's Vitals form starts from the latest rooming set; saving it is the review.
  const roomingLatest =
    rooming?.found && rooming.patient_id === id
      ? [...rooming.batches].sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0]?.measurements
      : undefined;
  const diagnosisEntries: DiagnosisEntry[] = Array.isArray(diagnosisCatalog?.data) ? diagnosisCatalog.data : [];
  const consultationDocument = readConsultationDocument(consultationRead?.data?.document);
  const consultationUnavailable = Boolean(draft && (
    consultationRead?.error
    || !consultationRead?.data
    || consultationRead.data.updated_at !== draft.updated_at
    || (consultationRead.data.document && !consultationDocument)
  ));
  const currentConsultationContext = [
    {
      label: "Recent visits",
      entries: visitsUnavailable ? null : visits.filter((visit) => visit.id !== draft?.id).slice(0, 3)
        .map((visit) => visit.reason?.trim() || "Visit recorded"),
    },
    {
      label: "Active problems",
      entries: Array.isArray(s.active_problems)
        ? s.active_problems.slice(0, 3).map((row) => String(row.code_display ?? row.display ?? "Recorded problem"))
        : null,
    },
    {
      label: "Recorded medicines",
      entries: Array.isArray(s.current_medications) ? activeMedicationNames.slice(0, 3) : null,
    },
    {
      label: "Recorded allergies",
      entries: Array.isArray(s.allergies) ? allergyNames.slice(0, 3) : null,
    },
    {
      label: "Recent results",
      // D105: a name alone hid a critical value; show value, flag and provisional state, critical first.
      entries: Array.isArray(s.recent_results) ? [...s.recent_results]
        .sort((a, b) => flagRank(b.interpretation) - flagRank(a.interpretation)).slice(0, 3).map((row) => {
          const flag = typeof row.interpretation === "string" ? FLAG_LABELS[row.interpretation.toUpperCase()] : undefined;
          return [
            String(row.code_display ?? row.display ?? row.title ?? "Recorded result"),
            row.value_quantity != null ? `${String(row.value_quantity)}${row.value_unit ? ` ${String(row.value_unit)}` : ""}` : null,
            flag && flag !== "Normal" ? flag.toLowerCase() : null,
            row.is_provisional === true ? "provisional" : null,
          ].filter(Boolean).join(" · ");
        }) : null,
    },
    {
      label: "Open referrals",
      entries: Array.isArray(facilityReferralsRaw)
        ? patientReferrals.filter((item) => ["pending", "accepted"].includes(item.status))
          .slice(0, 3).map((item) => item.target_specialty || "Referral under review")
        : null,
    },
  ];
  const returnToVisit =
    sp.visit && draft?.id === sp.visit ? (
      <input type="hidden" name="returnToVisit" value={draft.id} />
    ) : null;
  const visitPanel = (
    <>
      {!activeFacility && (
        <p>Select your facility to enter or update clinical information.</p>
      )}
      {permissionUnavailable && (
        <p role="status">
          Some editing permissions could not be checked. Refresh this chart
          before continuing.
        </p>
      )}
      {visitsUnavailable ? (
        <p role="status">
          Visit information is unavailable. Refresh the chart before starting or
          editing a visit.
        </p>
      ) : chooseVisit ? (
        <section className="space-y-3 rounded-[var(--radius-md)] border border-line bg-raised p-5">
          <h2 className="font-semibold text-ink">
            {openVisits.length
              ? "Choose an open visit"
              : "This visit is no longer open"}
          </h2>
          <p className="text-sm text-ink-2">
            {openVisits.length
              ? "Select the visit you want to document."
              : "Open the chart again to see current visits."}
          </p>
          {openVisits.length ? (
            <ul className="divide-y divide-line">
              {openVisits.map((visit) => (
                <li key={visit.id}>
                  <Link
                    href={`/patients/${encodeURIComponent(id)}?visit=${encodeURIComponent(visit.id)}`}
                    className="block py-3 font-semibold text-accent-ink"
                  >
                    {visit.reason || "Open visit"} ·{" "}
                    {visit.period_start
                      ? new Date(visit.period_start).toLocaleString("en-GB", {
                          timeZone: "Asia/Karachi",
                        })
                      : visit.id.slice(0, 8)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link
              className="text-accent-ink underline"
              href={`/patients/${encodeURIComponent(id)}`}
            >
              Return to patient chart
            </Link>
          )}
        </section>
      ) : (
        <div key={draft?.id ?? "new"} className="space-y-5 print:hidden">
          {activeFacility && !permissionUnavailable && canWrite.size === 0 && (
            <p>
              {consentViewOnly
                ? "The patient shared this record as view only. Ask them for view and update access to start a visit or add orders."
                : "This chart is open for review. Your current permissions allow viewing the clinical history."}
            </p>
          )}
          {canWrite.has("encounter.write") && (
            <details open className="rounded-[var(--radius-md)] border border-line bg-raised">
              <summary className="cursor-pointer px-5 py-3 font-semibold text-ink">Chart context for this consultation</summary>
              <dl className="grid gap-4 border-t border-line p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {currentConsultationContext.map(({ label, entries }) => (
                  <div key={label} className="min-w-0">
                    <dt className="font-semibold text-ink">{label}</dt>
                    <dd className="mt-1 text-ink-2">
                      {entries === null ? "Unavailable in this view" : entries.length === 0 ? "No entries visible in this view" : (
                        <ul className="list-disc space-y-1 break-words pl-4">
                          {entries.map((entry, index) => <li key={index}>{entry}</li>)}
                        </ul>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          <PatientReportedHistoryPanel patientId={id} />
          {/* Encounter Documentation Card */}
          {canWrite.has("encounter.write") && (
            <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-band/60 px-5 py-3.5">
                <h2 className="text-base font-semibold text-ink">
                  {draft ? "Continue visit" : "Start a visit"}
                </h2>
                {draft && dentalHere && dentalStageWorkspaceEnabled() && (
                  <Link className={dentalStageButton} href={`/visits/${encodeURIComponent(draft.id)}/dental`}>Dental treatment</Link>
                )}
                {draft && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wide text-accent-ink">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-accent-ink"
                    />
                    In progress
                  </span>
                )}
              </div>

              {consultationUnavailable ? (
                <p role="status" className="p-5 text-sm text-ink-2">
                  This consultation could not be opened for editing. Check the active facility and refresh the chart before continuing.
                </p>
              ) : (
                <ConsultationEditor
                  key={draft?.updated_at ?? "new"}
                  action={saveEncounter}
                  patientId={id}
                  encounterId={draft?.id}
                  requestId={draft ? undefined : crypto.randomUUID()}
                  expectedUpdatedAt={draft?.updated_at}
                  reason={draft?.reason ?? ""}
                  assessment={draft?.assessment ?? ""}
                  legacyNote={draft?.note ?? ""}
                  document={consultationDocument}
                  classCode={consultationRead?.data?.class_code}
                  emergencyOption={atHospital}
                  stale={consultationRead?.data?.stale === true}
                />
              )}
            </section>
          )}

          {draft && (
            <>
              {rooming?.found && rooming.patient_id === id && (
                <VisitTask title="Rooming vitals from the care team">
                  <div className="space-y-3 p-5">
                    <p className="text-sm text-ink-2">These staff-captured readings do not become signed clinical observations automatically. The Vitals form starts with the latest set: check it, then save it to add it to the record.</p>
                    <RoomingReadings batches={rooming.batches} timeZone={rooming.timezone} />
                  </div>
                </VisitTask>
              )}
              <div className="grid items-start gap-3 lg:grid-cols-2">
                {/* Record Vitals Card */}
                {canWrite.has("observation.write") && (
                  <VisitTask title="Vitals">
                    <form action={recordVitals} autoComplete="off">
                      <input type="hidden" name="patientId" value={id} />
                      {returnToVisit}
                      <input
                        type="hidden"
                        name="encounterId"
                        value={draft.id}
                      />
                      <div className="grid gap-3.5 p-5">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                          <div>
                            <label
                              htmlFor="vital-systolic-bp"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Systolic BP (mmHg)
                            </label>
                            <input
                              id="vital-systolic-bp"
                              name="systolicBp"
                              defaultValue={roomingLatest?.systolic ?? undefined}
                              type="number"
                              step="1"
                              min="1"
                              placeholder="120"
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="vital-diastolic-bp"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Diastolic BP (mmHg)
                            </label>
                            <input
                              id="vital-diastolic-bp"
                              name="diastolicBp"
                              defaultValue={roomingLatest?.diastolic ?? undefined}
                              type="number"
                              step="1"
                              min="1"
                              placeholder="80"
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="vital-pulse"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Pulse (beats/min)
                            </label>
                            <input
                              id="vital-pulse"
                              name="pulse"
                              defaultValue={roomingLatest?.pulse ?? undefined}
                              type="number"
                              step="1"
                              min="1"
                              placeholder="72"
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="vital-temp"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Temp (°C)
                            </label>
                            <input
                              id="vital-temp"
                              name="temp"
                              defaultValue={roomingLatest?.temperature ?? undefined}
                              type="number"
                              step="0.1"
                              min="25"
                              placeholder="37.0"
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="vital-weight"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Weight (kg)
                            </label>
                            <input
                              id="vital-weight"
                              name="weight"
                              defaultValue={roomingLatest?.weight ?? undefined}
                              type="number"
                              step="0.1"
                              min="0.5"
                              placeholder="70.0"
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                        </div>
                        <div className="pt-1">
                          <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover">
                            Record vitals
                          </SubmitButton>
                        </div>
                      </div>
                    </form>
                  </VisitTask>
                )}

                {/* Record Diagnosis (ICD-10) Card */}
                {canWrite.has("encounter.write") && (
                  <VisitTask title={visitDiagnoses.length ? `Diagnosis · ${visitDiagnoses.length}` : "Diagnosis"}>
                    {visitDiagnoses.length > 0 && (
                      <ul className="divide-y divide-line border-b border-line">
                        {visitDiagnoses.map((dx) => (
                          <li key={dx.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                            <span className="min-w-0 break-words text-ink">
                              {dx.code && <span className="mr-2 font-mono text-xs text-ink-3">{dx.code}</span>}
                              {dx.display ?? "Free-text diagnosis"}
                              {dx.system && dx.system !== ICD10_SYSTEM && <span className="ml-2 text-xs text-ink-3">({diagnosisSystemLabel(dx.system)})</span>}
                              {dx.alt_codes?.length ? <span className="block text-xs text-ink-3">Also {dx.alt_codes.map((alt) => `${diagnosisSystemLabel(alt.system)} ${alt.code}`).join(", ")}</span> : null}
                            </span>
                            <form action={withdrawDiagnosis}>
                              <input type="hidden" name="patientId" value={id} />
                              <input type="hidden" name="diagnosisId" value={dx.id} />
                              <input type="hidden" name="encounterId" value={draft.id} />
                              {returnToVisit}
                              <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover">
                                Recorded in error
                              </SubmitButton>
                            </form>
                          </li>
                        ))}
                      </ul>
                    )}
                    <form action={addDiagnosis} autoComplete="off">
                      <input type="hidden" name="patientId" value={id} />
                      {returnToVisit}
                      <input
                        type="hidden"
                        name="encounterId"
                        value={draft.id}
                      />
                      <div className="grid gap-3.5 p-5">
                        <ConsultationDiagnosis entries={diagnosisEntries} inputClass={INPUT_CLASS} search={searchDiagnosisCodes} />
                        <label className="grid gap-1 text-sm font-medium text-ink-2">
                          Diagnosis note (optional)
                          <input
                            name="note"
                            aria-label="Diagnosis note (optional)"
                            placeholder="Diagnosis note (optional)"
                            className={INPUT_CLASS}
                          />
                        </label>
                        <div className="pt-1">
                          <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover">
                            Add diagnosis
                          </SubmitButton>
                        </div>
                      </div>
                    </form>
                  </VisitTask>
                )}

                {/* Order a Test Card */}
                {canWrite.has("service_request.write") && (
                  <VisitTask title="Lab order">
                    <form action={createOrder} autoComplete="off">
                      <input type="hidden" name="patientId" value={id} />
                      {returnToVisit}
                      <input
                        type="hidden"
                        name="encounterId"
                        value={draft.id}
                      />
                      <input
                        type="hidden"
                        name="system"
                        value="http://loinc.org"
                      />
                      <div className="grid gap-3.5 p-5">
                        <ChartLabOrder inputClass={INPUT_CLASS} />
                        <label className="grid gap-1 text-sm font-medium text-ink-2">
                          Clinical reason (optional)
                          <input
                            name="reason"
                            placeholder="Clinical reason"
                            className={INPUT_CLASS}
                          />
                        </label>
                        <div>
                          <label
                            htmlFor="target-lab"
                            className="mb-1 block text-xs font-medium text-ink-3"
                          >
                            Receiving lab
                          </label>
                          {labFacilitiesRaw == null && (
                            <p role="status" className="mb-2 text-sm text-warn">
                              The lab directory is unavailable. Sending now
                              routes this order to any eligible lab.
                            </p>
                          )}
                          <select
                            id="target-lab"
                            name="targetLabId"
                            defaultValue=""
                            className={INPUT_CLASS}
                          >
                            <option value="">Any eligible lab</option>
                            {labFacilities.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="pt-1">
                          <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover">
                            Send to lab
                          </SubmitButton>
                        </div>
                      </div>
                    </form>
                  </VisitTask>
                )}

                {/* Prescribe Medication Card */}
                {canWrite.has("medication_request.write") && (
                  <VisitTask title="Prescription">
                    <form action={prescribe} autoComplete="off">
                      <input type="hidden" name="patientId" value={id} />
                      {returnToVisit}
                      <input
                        type="hidden"
                        name="encounterId"
                        value={draft.id}
                      />
                      <div className="grid gap-3.5 p-5">
                        {formulary == null && (
                          <p role="status" className="text-sm text-warn">
                            The formulary could not load. Refresh this chart
                            before prescribing.
                          </p>
                        )}
                        <PrescriptionSafetyPreview
                          key={draft.id}
                          patientId={id}
                          medications={meds}
                          encounterId={draft.id}
                          requestKey={crypto.randomUUID()}
                          allergies={allergyNames}
                          currentMedications={activeMedicationNames}
                          historyAvailable={Boolean(
                            summary &&
                            Array.isArray(s.allergies) &&
                            Array.isArray(s.current_medications),
                          )}
                        >
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <label className="grid gap-1 text-sm font-medium text-ink-2">
                              Amount per dose
                              <input
                                name="doseQuantity"
                                type="number"
                                min="0.000001"
                                step="any"
                                required
                                className={INPUT_CLASS}
                              />
                            </label>
                            <label className="grid gap-1 text-sm font-medium text-ink-2">
                              Frequency
                              <select
                                name="frequency"
                                aria-label="Frequency"
                                required
                                className={INPUT_CLASS}
                              >
                                <option value="">Choose frequency</option>
                                {[
                                  ["OD", "Once daily"],
                                  ["BD", "Twice daily"],
                                  ["TDS", "Three times daily"],
                                  ["QID", "Four times daily"],
                                ].map(([f, label]) => (
                                  <option key={f} value={f}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="grid gap-1 text-sm font-medium text-ink-2">
                              Duration (days)
                              <input
                                name="durationDays"
                                aria-label="Duration (days)"
                                type="number"
                                min="1"
                                className={`${INPUT_CLASS} tabular-nums`}
                              />
                            </label>
                            <label className="grid gap-1 text-sm font-medium text-ink-2">
                              Quantity to dispense
                              <input
                                name="dispenseQuantity"
                                aria-label="Dispense quantity"
                                type="number"
                                min="0.000001"
                                step="any"
                                required
                                className={`${INPUT_CLASS} tabular-nums`}
                              />
                            </label>
                            <label className="grid gap-1 text-sm font-medium text-ink-2">
                              Dose unit
                              <select
                                name="doseUnit"
                                aria-label="Dose unit"
                                required
                                className={INPUT_CLASS}
                              >
                                <option value="">Choose dose unit</option>
                                {[
                                  "tablet",
                                  "capsule",
                                  "ml",
                                  "mg",
                                  "mcg",
                                  "vial",
                                  "puff",
                                  "drop",
                                  "unit",
                                ].map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="grid gap-1 text-sm font-medium text-ink-2">
                            Patient instructions
                            <input
                              name="instructions"
                              placeholder="Instructions (after meals…)"
                              className={INPUT_CLASS}
                            />
                          </label>
                          <div>
                            <label
                              htmlFor="target-pharmacy"
                              className="mb-1 block text-xs font-medium text-ink-3"
                            >
                              Receiving pharmacy
                            </label>
                            {pharmacyFacilitiesRaw == null && (
                              <p
                                role="status"
                                className="mb-2 text-sm text-warn"
                              >
                                The pharmacy directory is unavailable. Sending
                                now routes this prescription to any eligible
                                pharmacy.
                              </p>
                            )}
                            <select
                              id="target-pharmacy"
                              name="targetPharmacyId"
                              defaultValue=""
                              className={INPUT_CLASS}
                            >
                              <option value="">Any eligible pharmacy</option>
                              {pharmacyFacilities.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </PrescriptionSafetyPreview>
                      </div>
                    </form>
                  </VisitTask>
                )}
              </div>

              {draft && thread == null && (
                <p role="status">The activity for this visit is unavailable.</p>
              )}
              {reportCorrections.length > 0 && (
                <ul className="grid gap-2">
                  {reportCorrections.map((c) => (
                    <li key={`${c.report_id}-${c.seq}`} role="status"
                      className="rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-5 py-3 text-sm leading-relaxed text-ink">
                      <span className="font-semibold">{c.lab ?? "The laboratory"} corrected a result on {formatTimestamp(c.amended_at)}.</span>{" "}
                      {(c.changes ?? []).map((ch) => `${ch.display ?? "Result"} changed from ${ch.prior_value ?? "—"} to ${ch.new_value ?? "—"}${ch.unit ? ` ${ch.unit}` : ""}.`).join(" ")}
                      {c.reason ? ` Reason: ${c.reason}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              {declinedPrescriptions.length > 0 && (
                <ul className="grid gap-2">
                  {declinedPrescriptions.map((d) => (
                    <li
                      key={d.id}
                      role="status"
                      className="rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-5 py-3 text-sm leading-relaxed text-ink"
                    >
                      <span className="font-semibold">
                        The pharmacy declined {d.medication ?? "a prescription"}.
                      </span>{" "}
                      {d.reason ? `Pharmacist's note: ${d.reason}` : "The pharmacist left no note."}
                    </li>
                  ))}
                </ul>
              )}
              {draft && items.length > 0 && (
                <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
                  <div className="border-b border-line bg-band/60 px-5 py-3.5">
                    <h2 className="text-base font-semibold text-ink">
                      This encounter · {items.length}
                    </h2>
                  </div>
                  <ul className="divide-y divide-line">
                    {items.map((it, i) => (
                      <li
                        key={i}
                        className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"
                      >
                        <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide text-ink-3">
                          {ENTRY_TYPE_LABELS[it.entry_type ?? ""] ?? it.entry_type?.replace("_", " ")}
                        </span>
                        <span className="font-medium text-ink-2">
                          {it.entry_type === "encounter" ? encounterClassLabel(it.title) : it.title}
                        </span>
                        <span className="ml-auto font-mono text-[11px] uppercase text-ink-4">
                          {ENTRY_STATUS_LABELS[it.status ?? ""] ?? it.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Sign & Close Encounter Card */}
              {/* The action existed with no control on any screen, so a visit could never be closed: every
                patient accumulated open in-progress encounters. Signing is what makes a note final. */}
              {canWrite.has("encounter.write") && !consultationUnavailable && (
                <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
                  <div className="border-b border-line bg-band/60 px-5 py-3.5">
                    <h2 className="text-base font-semibold text-ink">
                      Review and sign
                    </h2>
                  </div>
{draftAuthor ? (
                  <ReviewVisitSignature action={finalizeEncounter}>
                    <input type="hidden" name="patientId" value={id} />
                    {returnToVisit}
                    <input type="hidden" name="encounterId" value={draft.id} />
                    <input type="hidden" name="expectedUpdatedAt" value={draft.updated_at} />
                    <p className="mb-4 text-sm leading-relaxed text-ink-2">
                      Signing closes the visit. Later corrections are recorded
                      in a dated addendum.
                    </p>
                    <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent-ink/50 hover:bg-hover">
                      Sign and close visit
                    </SubmitButton>
                  </ReviewVisitSignature>
                  ) : (
                    <p className="px-5 py-4 text-sm leading-relaxed text-ink-2">
                      The clinician who started this visit signs it. Your notes and orders stay on the visit.
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}
      {draft && (
        <div className="hidden print:block">
          <h3 className="font-semibold">{draft.reason ?? "Open visit"}</h3>
          <p className="whitespace-pre-wrap">{draft.note}</p>
          <p className="whitespace-pre-wrap">{draft.assessment}</p>
        </div>
      )}
    </>
  );

  const historyPanel = (
    <>
      {summary ? (
        <VitalsTrendStrip observations={vitalObservations} />
      ) : (
        <p role="status">
          The clinical summary and vital signs are unavailable.
        </p>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Panel
          title="Active problems"
          rows={s.active_problems}
          nameKey="code_display"
        />
        <Panel
          title="Allergies"
          rows={s.allergies}
          nameKey="code_display"
          tone="danger"
        />
        <Panel
          title="Current medications"
          rows={s.current_medications}
          nameKey="code_display"
        />
        <Panel
          title="Recent results"
          rows={s.recent_results}
          nameKey="code_display"
        />
      </div>
      {visitsUnavailable ? (
        <p role="status">Visit history is unavailable.</p>
      ) : (
        <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
          <div className="border-b border-line bg-band/60 px-4 py-3">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
              Encounter history · {visits.length}
            </h2>
          </div>
          <ul className="divide-y divide-line">
            {visits.slice(0, 8).map((v) => (
              <li key={v.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-ink-3">
                    {v.status}
                  </span>
                  <Link
                    href={`/visits/${v.id}?from=chart`}
                    className="font-medium text-accent-ink underline-offset-4 hover:underline"
                  >
                    {v.reason ?? "View visit"}
                  </Link>
                  <span className="ml-auto font-mono text-[11px] tabular-nums text-ink-4">
                    {formatTimestamp(v.period_start)}
                  </span>
                </div>
                {v.note && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-3">
                    {v.note}
                  </p>
                )}
              </li>
            ))}
            {visits.length === 0 && (
              <li className="px-4 py-4 text-xs text-ink-4">
                No encounters yet.
              </li>
            )}
          </ul>
        </section>
      )}
      <SectionCard
        title="Patient timeline"
        titleId="longitudinal-timeline-heading"
        description="Latest visits, vitals, results, medicines, and record-sharing updates."
        className="mt-6"
      >
        {longitudinalTimelineRaw == null && (
          <p role="status" className="mb-3 text-sm text-warn">
            Some timeline entries could not be loaded.
          </p>
        )}
        <PatientTimeline events={timelineEvents} />
      </SectionCard>
    </>
  );

  const carePanel = (
    <>
      <div className="flex flex-wrap gap-2 print:hidden">
        {activeFacility?.organization_id && (
          <>
            <CarePlanModal
              patientId={id}
              patientName={patientFullName}
              facilityId={activeFacility.organization_id}
              createCarePlanAction={createCarePlan}
            />
            <ImmunizationModal
              patientId={id}
              patientName={patientFullName}
              facilityId={activeFacility.organization_id}
              recordImmunizationAction={recordImmunization}
            />
          </>
        )}
        {activeFacility && (
          <ClinicalReferralModal
            patientId={id}
            patientName={patientFullName}
            encounterId={draft?.id ?? null}
            returnToVisit={sp.visit && draft?.id === sp.visit ? draft.id : null}
            createReferralAction={createClinicalReferral}
          />
        )}
      </div>
      {facilityReferralsRaw == null ? (
        <p role="status">Referral information is unavailable.</p>
      ) : (
        <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
          <div className="flex items-center justify-between border-b border-line bg-band/60 px-4 py-3">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
              Specialist referrals · {patientReferrals.length}
            </h2>
            <Link
              href="/worklist"
              className="text-[11px] font-medium text-accent-ink underline-offset-2 hover:underline"
            >
              Worklist →
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {patientReferrals.slice(0, 6).map((ref) => (
              <li key={ref.id} className="space-y-1.5 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">
                    {ref.target_specialty}
                  </span>
                  <span
                    className={`rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      ref.priority === "stat"
                        ? "border-danger/40 bg-danger-surface text-danger"
                        : ref.priority === "urgent"
                          ? "border-warn/40 bg-warn-surface text-warn"
                          : "border-line-strong bg-sunken text-ink-3"
                    }`}
                  >
                    {ref.priority}
                  </span>
                  <span className="ml-auto">
                    <StatusBadge status={ref.status} />
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-ink-3">
                  {ref.reason_text}
                </p>
              </li>
            ))}
            {patientReferrals.length === 0 && (
              <li className="px-4 py-3 text-xs text-ink-4">
                No specialist referrals recorded.
              </li>
            )}
          </ul>
        </section>
      )}
      {carePlansRaw == null ? (
        <p role="status">Care plans are unavailable.</p>
      ) : (
        <CarePlansPanel
          plans={carePlans}
          updateCarePlanAction={updateCarePlan}
        />
      )}
      {immunizationsRaw == null ? (
        <p role="status">Vaccination history is unavailable.</p>
      ) : (
        <ImmunizationsPanel immunizations={immunizations} />
      )}
      {activeFacility?.organization_id &&
        (patientRefillsRaw == null ? (
          <p role="status">Refill requests are unavailable.</p>
        ) : (
          <RefillRequestsPanel
            facilityId={activeFacility.organization_id}
            refills={patientRefills}
            canReview={canReviewRefills}
            onReviewAction={reviewPrescriptionRefill}
          />
        ))}
    </>
  );

  const documentsPanel = (
    <>
      <div className="flex flex-wrap gap-2 print:hidden">
        {activeFacility?.organization_id && (
          <CertificateModal
            patientId={id}
            patientName={patientFullName}
            facilityId={activeFacility.organization_id}
            encounterId={draft?.id ?? null}
            issueCertificateAction={issueMedicalCertificate}
          />
        )}
        <PrintButton label="Print summary" />
        {exportFormat && <a
          href={`/api/patients/${id}/export`}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:border-accent-ink/50 hover:bg-hover hover:text-ink"
        >
          {exportFormat === "fhir" ? "Download FHIR record" : "Download record"}
        </a>}
      </div>
      {certificatesRaw == null ? (
        <p role="status">Certificates are unavailable.</p>
      ) : (
        <CertificatesPanel
          certificates={certificates}
          revokeCertificateAction={revokeMedicalCertificate}
        />
      )}
    </>
  );

  const messagesPanel = activeFacility?.organization_id ? (
    careMessagesRaw == null ? (
      <p role="status">Care team messages are unavailable.</p>
    ) : (
      <CareMessagesThread
        messages={careMessages}
        viewerKind="staff"
        facilityName={facilityName}
        sendMessageAction={sendCareMessage.bind(null, id)}
        markReadAction={markCareMessagesRead.bind(null, id)}
      />
    )
  ) : (
    <p>Select a facility to see its care team messages.</p>
  );

  return (
    <div>
      {/* A merged record answers with the survivor (ADR-0012), and the page says which id was asked
          for. Silence here would let a desk believe it opened the record it typed. */}
      {sp.mergedFrom && (
        <p className="mb-4 rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface/60 px-4 py-3 text-sm text-warn">
          The record you opened ({sp.mergedFrom.slice(0, 8)}…) was merged into
          this patient record.
        </p>
      )}

      {/* Once the chart is open, a left-over "request sent" note is stale. */}
      {((sp.ok && sp.ok !== "consent_requested") || sp.err) && (
        <p
          role="status"
          className={
            sp.err
              ? "mb-4 rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface/60 px-4 py-3 text-sm text-warn"
              : "mb-4 rounded-[var(--radius-md)] border border-accent-ink/35 bg-accent-surface/50 px-4 py-3 text-sm text-accent-ink"
          }
        >
          {sp.err
            ? formatPatientError(sp.err)
            : (OK_MESSAGES[sp.ok ?? ""] ?? "Saved.")}
        </p>
      )}

      <Link
        href="/worklist"
        className="mb-3 inline-flex min-h-10 items-center text-sm font-medium text-accent-ink print:hidden"
      >
        ← Back to my clinical work
      </Link>
      <div className="mb-4 hidden print:block">
        <WumiLogo variant="full" size="md" />
      </div>
      <header className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-accent-ink/25 bg-accent-surface text-sm font-semibold tracking-tight text-accent-ink"
            >
              {initials}
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                {patient.given_name} {patient.family_name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3">
                <span className="inline-flex items-center gap-1.5 font-mono font-medium text-ink-2">
                  {patient.app_id}
                  {patient.app_id && (
                    <CopyButton
                      value={patient.app_id}
                      label="Copy patient App ID"
                    />
                  )}
                </span>
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span className="capitalize">{patient.gender}</span>
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span className="tabular-nums">born {patient.birth_date}</span>
              </p>
            </div>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-2">
            {activeFacility && (
              <ConsentBreakGlassModal
                patientId={id}
                facilityName={facilityName}
                access={access}
                requestAction={requestPatientConsent}
                breakGlassAction={triggerBreakGlass}
              />
            )}
          </div>
        </div>

        {!Array.isArray(s.allergies) && (
          <p className="mt-3 text-sm font-medium text-warn">
            Allergy history unavailable
          </p>
        )}
        {activeAllergies.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-danger">
              Allergy alert
            </span>
            {activeAllergies.slice(0, 6).map((a, idx) => (
              <span
                key={idx}
                className="rounded-full border border-danger/35 bg-danger-surface px-2.5 py-0.5 text-xs font-medium text-danger"
              >
                {String(a.code_display ?? a.display ?? "Recorded allergy")}
              </span>
            ))}
            {activeAllergies.length > 6 && (
              <details className="basis-full text-sm text-danger">
                <summary className="cursor-pointer">
                  Show {activeAllergies.length - 6} more allergies
                </summary>
                <ul className="mt-2 list-disc pl-5">
                  {activeAllergies.slice(6).map((item, index) => (
                    <li key={index}>
                      {String(
                        item.code_display ?? item.display ?? "Recorded allergy",
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line pt-3.5 text-xs text-ink-3">
          <span>
            Record sharing{" "}
            <b className="font-semibold text-ink">
              {String(access.posture ?? "—")}
            </b>
          </span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <span>
            {typeof access.break_glass_until === "string"
              ? `Emergency access, audited, until ${formatTimestamp(access.break_glass_until)}`
              : access.consent_whole
              ? "Patient permission covers the whole record"
              : access.open_widened
                ? "Access includes records available under open sharing"
                : grantedCategories.length
                  ? "Patient permission covers " + grantedCategories.join(", ")
                  : "View access details for the scope of this visit"}
          </span>
        </p>
      </header>
      <ChartSections
        key={id + ":" + (activeFacility?.organization_id ?? "")}
        sections={[
          { id: "visit", label: "This visit", content: visitPanel },
          { id: "history", label: "History", content: historyPanel },
          { id: "care", label: "Ongoing care", content: carePanel },
          { id: "documents", label: "Documents", content: documentsPanel },
          { id: "messages", label: "Messages", content: messagesPanel },
        ]}
      />
    </div>
  );
}

function VisitTask({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group/visit-task min-w-0 rounded-[var(--radius-md)] border border-line bg-raised open:lg:col-span-2">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[var(--radius-md)] px-5 py-3 font-semibold text-ink hover:bg-hover [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          className="h-4 w-4 text-ink-3 group-open/visit-task:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

function Panel({
  title,
  rows,
  nameKey,
  tone = "default",
}: {
  title: string;
  rows?: Record<string, unknown>[];
  nameKey: string;
  tone?: "default" | "danger";
}) {
  const visible = (rows ?? []).filter((r) => r.status !== "entered-in-error");
  const isDangerAlert = tone === "danger" && visible.length > 0;

  return (
    <section
      aria-label={title}
      className={`overflow-hidden rounded-[var(--radius-md)] border bg-raised shadow-[var(--lift-sm)] ${
        isDangerAlert ? "border-danger/35" : "border-line"
      }`}
    >
      <div
        className={`flex items-center justify-between border-b px-4 py-3 ${
          isDangerAlert
            ? "border-danger/25 bg-danger-surface/40"
            : "border-line bg-band/60"
        }`}
      >
        <h2
          className={`font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${
            isDangerAlert ? "text-danger" : "text-ink-3"
          }`}
        >
          {title}
          {Array.isArray(rows) ? ` · ${visible.length}` : ""}
        </h2>
      </div>
      <ul className="divide-y divide-line/60 px-4 py-1 text-sm text-ink-2">
        {visible.map((r, i) => {
          const isProvisional =
            r.is_provisional === true ||
            r.is_provisional === "true" ||
            r.status === "preliminary";
          return (
            <li key={i} className="flex flex-wrap items-baseline gap-2 py-2">
              <span className="text-sm text-ink">
                {String(
                  r[nameKey] ??
                    r.code_display ??
                    r.medication_code_display ??
                    r.display ??
                    "—",
                )}
              </span>
              {/* A result without its number is a filename. The flag is the database's own
                  interpretation, computed on write against the reference range. */}
              {(r.value_quantity != null || Boolean(r.value_string)) && (
                <span className="ml-auto font-mono text-xs tabular-nums text-ink-3">
                  {String(r.value_quantity ?? r.value_string)}
                  {r.value_unit ? ` ${String(r.value_unit)}` : ""}
                </span>
              )}
              {Boolean(r.interpretation) && (
                <ResultFlag flag={String(r.interpretation)} />
              )}
              {isProvisional && (
                <span className="rounded border border-warn/40 bg-warn-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-warn">
                  PROVISIONAL
                </span>
              )}
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="py-3 text-xs text-ink-4">
            {Array.isArray(rows) ? "None recorded." : "Unavailable."}
          </li>
        )}
      </ul>
    </section>
  );
}
