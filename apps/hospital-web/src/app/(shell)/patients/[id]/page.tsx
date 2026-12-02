import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { refusal } from "@/lib/errors";
import { CopyButton } from "@/components/ui/copy-button";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { CareMessagesThread, type CareMessageRecord } from "@/components/care-messages-thread";
import { CarePlanModal } from "@/components/care-plan-modal";
import { CarePlansPanel, type CarePlanRecord } from "@/components/care-plans-panel";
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
import { SoapQuickFill } from "@/components/soap-quick-fill";
import {
  VitalsTrendStrip,
  type RawObservation,
} from "@/components/vitals-trend-strip";
import {
  addDiagnosis,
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

const COMMON_ICD10_DIAGNOSES: readonly [string, string][] = [
  ["I10", "Essential hypertension"],
  ["E11.9", "Type 2 diabetes mellitus"],
  ["J06.9", "Acute upper respiratory infection"],
  ["A90", "Dengue fever"],
  ["D50.9", "Iron deficiency anaemia"],
  ["K29.7", "Gastritis"],
  ["K02.9", "Dental caries"],
];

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
  consent_requested: "Consent request sent to patient.",
  break_glass: "Emergency break-glass access recorded and audited.",
  referral_created: "Specialist referral created and queued.",
};

function formatPatientError(code: string): string {
  if (code === "break_glass_reason_too_short") {
    return "Emergency break-glass requires a clinical justification of at least 10 characters. (break_glass_reason_too_short)";
  }
  if (code === "reauth_required") {
    return "Your password was not accepted. Please check it and try again. (reauth_required)";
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
      status: String(row.status ?? (row.is_critical === true ? "critical" : "recorded")),
      timestamp: readRowTimestamp(row),
      href,
    });
  }

  for (const v of visits) {
    if (seenIds.has(`encounter:${v.id}`)) continue;
    seenIds.add(`encounter:${v.id}`);
    const detail = [v.assessment, v.note].filter(Boolean).join(" — ");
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
    const rawId = typeof row.id === "string" && row.id.trim() ? row.id.trim() : "";
    const vital = isVitalObservation(row);
    const category = vital ? "vital" : "lab";
    const key = rawId
      ? `${category}:${rawId}`
      : `${category}:idx-${index}-${String(row.code_display ?? row.display ?? "")}-${readRowTimestamp(row)}`;
    if (seenIds.has(key) || (rawId && (seenIds.has(`vital:${rawId}`) || seenIds.has(`lab:${rawId}`)))) {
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
    const rawId = typeof med.id === "string" && med.id.trim() ? med.id.trim() : "";
    const key = rawId ? `rx:${rawId}` : `rx:idx-${index}`;
    if (seenIds.has(key)) return;
    seenIds.add(key);

    const title = String(
      med.medication_code_display ?? med.code_display ?? med.display ?? "Medication",
    );
    const code = med.medication_code_code ?? med.code_code;
    events.push({
      id: key,
      category: "rx",
      title,
      detail: code ? `Formulary code ${code}` : "Active medication on patient chart.",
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
    } else if (entryType === "diagnostic_report" || entryType === "observation") {
      const vital = entryType === "observation" && isVitalObservation(row);
      const category = vital ? "vital" : "lab";
      if (seenIds.has(`vital:${resourceId}`) || seenIds.has(`lab:${resourceId}`)) {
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
    `Encounters: ${access.consent_encounters ? "granted" : "not granted"}`,
    `Diagnostics: ${access.consent_labs ? "granted" : "not granted"}`,
    `Prescriptions: ${access.consent_prescriptions ? "granted" : "not granted"}`,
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

export default async function PatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string; mergedFrom?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const [
    { data: record, error: recordError },
    { data: summary },
    { data: encounters },
    activeFacility,
  ] = await Promise.all([
    supabase.rpc("api_get_patient_record", { p_patient_id: id }),
    supabase.rpc("api_get_clinician_summary", { p_patient_id: id }),
    supabase.rpc("api_list_patient_encounters", { p_patient_id: id }),
    selectedFacility(supabase),
  ]);
  const facilityName = activeFacility?.name ?? "Active facility";

  // A record you cannot read is not an empty record. Showing "0 problems, 0 allergies" to a clinician
  // who has lost access is a lie about the patient, and a dangerous one: it reads as "nothing wrong".
  if (recordError || !record) {
    return (
      <div className="max-w-xl rounded-[var(--radius-lg)] border border-line bg-raised p-6 shadow-[var(--lift-sm)]">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-4">
          Record Access
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
          This record is not open to you
        </h1>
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
              : OK_MESSAGES[sp.ok ?? ""] ?? "Saved."}
          </p>
        )}
        {/* Deliberately not refusal(): the generic "your role cannot look patients up" copy is about
            the reception lookup, and it would be a lie here. The reason is stated below instead. */}
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-2">
          You are signed in, but nothing on this patient is visible to you right now.
        </p>
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-3">
          Access to a patient record comes from treatment, the patient&apos;s consent, or break-glass.
          A visit that has been signed and closed is no longer an open treatment relationship — which
          is why signing a visit removes the record from your list. Nothing has been lost: the note is
          stored, and the patient can still show it to you.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <ConsentBreakGlassModal
            patientId={id}
            facilityName={facilityName}
            access={{}}
            isLocked
            requestAction={requestPatientConsent}
            breakGlassAction={triggerBreakGlass}
          />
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
  const draft = visits.find((v) => v.status === "in-progress");

  const [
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
        (res) => (res.error ? { data: [] } : res),
        () => ({ data: [] }),
      ),
    supabase
      .rpc("api_list_patient_immunizations", {
        p_patient_id: id,
      })
      .then(
        (res) => (res.error ? { data: [] } : res),
        () => ({ data: [] }),
      ),
    supabase
      .rpc("api_list_patient_certificates", {
        p_patient_id: id,
        p_facility_id: activeFacility?.organization_id ?? null,
      })
      .then(
        (res) => (res.error ? { data: [] } : res),
        () => ({ data: [] }),
      ),
    activeFacility?.organization_id
      ? supabase
          .rpc("api_list_care_messages", {
            p_patient_id: id,
            p_facility_id: activeFacility.organization_id,
            p_limit: 50,
          })
          .then(
            (res) => (res.error ? { data: [] } : res),
            () => ({ data: [] }),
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
            (res) => (res.error ? { data: [] } : res),
            () => ({ data: [] }),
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
  const patientRefills: PrescriptionRefillItem[] = Array.isArray(patientRefillsRaw)
    ? (patientRefillsRaw as PrescriptionRefillItem[])
    : [];
  const canReviewRefills =
    activeFacility?.role === "doctor" || activeFacility?.role === "pharmacist";

  const items = (thread as { items?: Record<string, string>[] } | null)?.items ?? [];
  const meds = (formulary ?? []) as { code: string; display: string }[];
  const labFacilities = normalizeFacilities(labFacilitiesRaw);
  const pharmacyFacilities = normalizeFacilities(pharmacyFacilitiesRaw);
  const longitudinalEvents = normalizeLongitudinalEvents(longitudinalTimelineRaw);
  const patientReferrals = (
    Array.isArray(facilityReferralsRaw) ? facilityReferralsRaw : []
  ).filter(
    (r): r is {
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
      String(m.medication_code_display ?? m.code_display ?? m.display ?? "").trim(),
    )
    .filter(Boolean);
  const patientFullName =
    `${patient.given_name ?? ""} ${patient.family_name ?? ""}`.trim() || "Patient";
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

  return (
    <div>
      {/* A merged record answers with the survivor (ADR-0012), and the page says which id was asked
          for. Silence here would let a desk believe it opened the record it typed. */}
      {sp.mergedFrom && (
        <p className="mb-4 rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface/60 px-4 py-3 text-sm text-warn">
          You opened a record that has been merged into this one. Everything below is the surviving
          patient; the record you asked for ({sp.mergedFrom.slice(0, 8)}…) is kept, not deleted, and can be
          separated again by an administrator.
        </p>
      )}

      {(sp.ok || sp.err) && (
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
            : OK_MESSAGES[sp.ok ?? ""] ?? "Saved."}
        </p>
      )}

      {/* Patient Identity Banner Card */}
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
                    <CopyButton value={patient.app_id} label="Copy patient App ID" />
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

          {/* Offered only on this branch: the record itself loaded, so the export RPC — which runs the
              same access check — will not refuse. The route still answers 403 if it does. */}
          <div className="print:hidden flex flex-wrap items-center gap-2">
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
                <CertificateModal
                  patientId={id}
                  patientName={patientFullName}
                  facilityId={activeFacility.organization_id}
                  encounterId={draft?.id ?? null}
                  issueCertificateAction={issueMedicalCertificate}
                />
              </>
            )}
            <ClinicalReferralModal
              patientId={id}
              patientName={patientFullName}
              encounterId={draft?.id ?? null}
              createReferralAction={createClinicalReferral}
            />
            <ConsentBreakGlassModal
              patientId={id}
              facilityName={facilityName}
              access={access}
              requestAction={requestPatientConsent}
              breakGlassAction={triggerBreakGlass}
            />
            <PrintButton label="Print summary" />
            <a
              href={`/api/patients/${id}/export`}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:border-accent-ink/50 hover:bg-hover hover:text-ink"
            >
              Download record
            </a>
          </div>
        </div>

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
              <span className="text-xs font-medium text-danger">
                +{activeAllergies.length - 6} more
              </span>
            )}
          </div>
        )}

        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line pt-3.5 text-xs text-ink-3">
          <span>
            consent posture:{" "}
            <b className="font-semibold text-ink">
              {String(access.posture ?? "—")}
            </b>
          </span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <span>
            encounters{" "}
            <span
              className={
                access.consent_encounters ? "text-success" : "text-ink-4"
              }
            >
              {access.consent_encounters ? "granted" : "not granted"}
            </span>
          </span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <span>
            labs{" "}
            <span className={access.consent_labs ? "text-success" : "text-ink-4"}>
              {access.consent_labs ? "granted" : "not granted"}
            </span>
          </span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <span>
            prescriptions{" "}
            <span
              className={
                access.consent_prescriptions ? "text-success" : "text-ink-4"
              }
            >
              {access.consent_prescriptions ? "granted" : "not granted"}
            </span>
          </span>
        </p>
      </header>

      <VitalsTrendStrip observations={vitalObservations} />

      {/* Main 2-column EHR split */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Left Column: Active Encounter Documentation, Orders, Prescriptions, Sign-off */}
        <div className="space-y-6">
          {/* Encounter Documentation Card */}
          <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-band/60 px-5 py-3.5">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                {draft ? "Continue open visit" : "New encounter"}
              </h2>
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

            <form
              key={draft?.updated_at ?? "new"}
              action={saveEncounter}
              className="grid gap-3.5 p-5"
            >
              <input type="hidden" name="patientId" value={id} />
              {/* The open draft, if there is one. Without this the form minted a NEW encounter on every
                  save — which is why a patient's history filled with empty in-progress visits. */}
              <input type="hidden" name="encounterId" value={draft?.id ?? ""} />
              {/* The version this page read. If a colleague saves first, the server refuses rather than
                  letting this form quietly replace their note (G-65). */}
              <input
                type="hidden"
                name="expectedUpdatedAt"
                value={draft?.updated_at ?? ""}
              />
              <div>
                <input
                  id="encounter-reason"
                  name="reason"
                  defaultValue={draft?.reason ?? ""}
                  placeholder="Reason for visit"
                  className={INPUT_CLASS}
                />
              </div>
              <SoapQuickFill
                reasonId="encounter-reason"
                noteId="encounter-note"
                assessmentId="encounter-assessment"
              />
              <div>
                <textarea
                  id="encounter-note"
                  name="note"
                  rows={5}
                  defaultValue={draft?.note ?? ""}
                  placeholder="Clinical note"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <textarea
                  id="encounter-assessment"
                  name="assessment"
                  rows={3}
                  defaultValue={draft?.assessment ?? ""}
                  placeholder="Assessment"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="pt-1">
                <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover">
                  Save encounter
                </SubmitButton>
              </div>
            </form>
          </section>

          {draft && items.length > 0 && (
            <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
              <div className="border-b border-line bg-band/60 px-5 py-3.5">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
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
                      {it.entry_type?.replace("_", " ")}
                    </span>
                    <span className="font-medium text-ink-2">{it.title}</span>
                    <span className="ml-auto font-mono text-[11px] uppercase text-ink-4">
                      {it.status}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {draft && (
            <>
              {/* Record Vitals Card */}
              <form
                action={recordVitals}
                className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]"
              >
                <div className="border-b border-line bg-band/60 px-5 py-3.5">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                    Record vitals
                  </h2>
                </div>
                <input type="hidden" name="patientId" value={id} />
                <input type="hidden" name="encounterId" value={draft.id} />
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
                        type="number"
                        step="0.1"
                        min="0.5"
                        placeholder="70.0"
                        className={`${INPUT_CLASS} tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="pt-1">
                    <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover">
                      Record vitals
                    </SubmitButton>
                  </div>
                </div>
              </form>

              {/* Record Diagnosis (ICD-10) Card */}
              <form
                action={addDiagnosis}
                className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]"
              >
                <div className="border-b border-line bg-band/60 px-5 py-3.5">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                    Record diagnosis (ICD-10)
                  </h2>
                </div>
                <input type="hidden" name="patientId" value={id} />
                <input type="hidden" name="encounterId" value={draft.id} />
                <div className="grid gap-3.5 p-5">
                  <div>
                    <label
                      htmlFor="icd10-diagnosis"
                      className="mb-1 block text-xs font-medium text-ink-3"
                    >
                      ICD-10 diagnosis
                    </label>
                    <select
                      id="icd10-diagnosis"
                      name="diagnosis"
                      className={INPUT_CLASS}
                    >
                      {COMMON_ICD10_DIAGNOSES.map(([code, display]) => (
                        <option key={code} value={`${code}|${display}`}>
                          {code} — {display}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    name="note"
                    aria-label="Diagnosis note"
                    placeholder="Diagnosis note (optional)"
                    className={INPUT_CLASS}
                  />
                  <div className="pt-1">
                    <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover">
                      Add diagnosis
                    </SubmitButton>
                  </div>
                </div>
              </form>

              {/* Order a Test Card */}
              <form
                action={createOrder}
                className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]"
              >
                <div className="border-b border-line bg-band/60 px-5 py-3.5">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                    Order a test
                  </h2>
                </div>
                <input type="hidden" name="patientId" value={id} />
                <input type="hidden" name="encounterId" value={draft.id} />
                <input type="hidden" name="system" value="http://loinc.org" />
                <div className="grid gap-3.5 p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      name="code"
                      aria-label="Diagnosis code"
                      className={INPUT_CLASS}
                    >
                      {[
                        ["58410-2", "CBC panel"],
                        ["4548-4", "HbA1c"],
                        ["2345-7", "Glucose"],
                        ["2160-0", "Creatinine"],
                      ].map(([c, d]) => (
                        <option key={c} value={c}>
                          {d} ({c})
                        </option>
                      ))}
                    </select>
                    <input
                      name="display"
                      required
                      placeholder="Test name"
                      defaultValue="CBC panel"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <input
                    name="reason"
                    placeholder="Clinical reason"
                    className={INPUT_CLASS}
                  />
                  <div>
                    <label
                      htmlFor="target-lab"
                      className="mb-1 block text-xs font-medium text-ink-3"
                    >
                      Target lab
                    </label>
                    <select
                      id="target-lab"
                      name="targetLabId"
                      defaultValue=""
                      className={INPUT_CLASS}
                    >
                      <option value="">All labs (global)</option>
                      {labFacilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="pt-1">
                    <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover">
                      Send to lab
                    </SubmitButton>
                  </div>
                </div>
              </form>

              {/* Prescribe Medication Card */}
              <form
                action={prescribe}
                className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]"
              >
                <div className="border-b border-line bg-band/60 px-5 py-3.5">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                    Prescribe
                  </h2>
                </div>
                <input type="hidden" name="patientId" value={id} />
                <input type="hidden" name="encounterId" value={draft.id} />
                <div className="grid gap-3.5 p-5">
                  <select
                    id="prescribe-medication"
                    name="medication"
                    aria-label="Medication"
                    className={INPUT_CLASS}
                  >
                    {meds.map((m) => (
                      <option key={m.code} value={`${m.code}|${m.display}`}>
                        {m.display}
                      </option>
                    ))}
                  </select>
                  <PrescriptionSafetyPreview
                    allergies={allergyNames}
                    currentMedications={activeMedicationNames}
                    selectId="prescribe-medication"
                    overrideCheckboxId="prescribe-allergy-override"
                  />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <select
                      name="frequency"
                      aria-label="Frequency"
                      className={INPUT_CLASS}
                    >
                      {["OD", "BD", "TDS", "QID"].map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                    <input
                      name="durationDays"
                      aria-label="Duration (days)"
                      type="number"
                      min="1"
                      defaultValue="7"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                    <input
                      name="dispenseQuantity"
                      aria-label="Dispense quantity"
                      type="number"
                      min="1"
                      defaultValue="14"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                    <select
                      name="doseUnit"
                      aria-label="Dose unit"
                      defaultValue="tablet"
                      className={INPUT_CLASS}
                    >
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
                  </div>
                  <input
                    name="instructions"
                    placeholder="Instructions (after meals…)"
                    className={INPUT_CLASS}
                  />
                  <div>
                    <label
                      htmlFor="target-pharmacy"
                      className="mb-1 block text-xs font-medium text-ink-3"
                    >
                      Target pharmacy
                    </label>
                    <select
                      id="target-pharmacy"
                      name="targetPharmacyId"
                      defaultValue=""
                      className={INPUT_CLASS}
                    >
                      <option value="">All pharmacies (global)</option>
                      {pharmacyFacilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="rounded-[var(--radius-sm)] border border-warn/30 bg-warn-surface/35 p-3">
                    <label className="flex items-center gap-2 text-xs font-medium text-warn">
                      <input
                        id="prescribe-allergy-override"
                        type="checkbox"
                        name="allergyOverride"
                        className="accent-accent"
                      />
                      override allergy block
                    </label>
                    <input
                      name="allergyOverrideReason"
                      placeholder="Override reason"
                      className={`mt-2.5 ${INPUT_CLASS}`}
                    />
                  </div>
                  <div className="pt-1">
                    <SubmitButton className="w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover">
                      Prescribe
                    </SubmitButton>
                  </div>
                </div>
              </form>

              {/* Sign & Close Encounter Card */}
              {/* The action existed with no control on any screen, so a visit could never be closed: every
                  patient accumulated open in-progress encounters. Signing is what makes a note final. */}
              <section className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
                <div className="border-b border-line bg-band/60 px-5 py-3.5">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                    Sign &amp; close encounter
                  </h2>
                </div>
                <form action={finalizeEncounter} className="p-5">
                  <input type="hidden" name="patientId" value={id} />
                  <input type="hidden" name="encounterId" value={draft.id} />
                  <p className="mb-4 text-xs leading-relaxed text-ink-3">
                    Signing closes this visit. The note stays readable and can only be changed by an
                    addendum — it cannot be edited after signing.
                  </p>
                  <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent-ink/50 hover:bg-hover">
                    Sign and close encounter
                  </SubmitButton>
                </form>
              </section>
            </>
          )}
        </div>

        {/* Right Column: Clinical Summary Rail */}
        <aside className="space-y-4">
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
                      href={`/visits/${v.id}`}
                      className="font-medium text-accent-ink underline-offset-4 hover:underline"
                    >
                      {v.reason ?? "View visit"}
                    </Link>
                    <span className="ml-auto font-mono text-[11px] tabular-nums text-ink-4">
                      {v.period_start?.slice(0, 16).replace("T", " ")}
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
        </aside>
      </div>

      {/* Prescription Refill Requests */}
      {activeFacility?.organization_id && (
        <div className="mt-6">
          <RefillRequestsPanel
            facilityId={activeFacility.organization_id}
            refills={patientRefills}
            canReview={canReviewRefills}
            onReviewAction={reviewPrescriptionRefill}
          />
        </div>
      )}

      {/* Chronic Care Plans */}
      <div className="mt-6">
        <CarePlansPanel plans={carePlans} updateCarePlanAction={updateCarePlan} />
      </div>

      {/* Immunizations & Patient Care Messaging */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <ImmunizationsPanel immunizations={immunizations} />
        {activeFacility?.organization_id && (
          <CareMessagesThread
            messages={careMessages}
            viewerKind="staff"
            facilityName={facilityName}
            sendMessageAction={sendCareMessage.bind(null, id)}
            markReadAction={markCareMessagesRead.bind(null, id)}
          />
        )}
      </div>

      {/* Digital Medical Certificates */}
      <div className="mt-6">
        <CertificatesPanel
          certificates={certificates}
          revokeCertificateAction={revokeMedicalCertificate}
        />
      </div>

      {/* Longitudinal Clinical Timeline */}
      <SectionCard
        title="Longitudinal clinical timeline"
        titleId="longitudinal-timeline-heading"
        description="Reverse-chronological feed of encounters, vitals, lab results, prescriptions, and active consent posture."
        className="mt-6"
      >
        <PatientTimeline events={timelineEvents} />
      </SectionCard>
    </div>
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
          {title} · {visible.length}
        </h2>
      </div>
      <ul className="divide-y divide-line/60 px-4 py-1 text-sm text-ink-2">
        {visible.slice(0, 8).map((r, i) => {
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
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    ["L", "H", "LL", "HH", "A"].includes(String(r.interpretation))
                      ? "bg-danger-surface text-danger"
                      : "text-ink-4"
                  }`}
                >
                  {String(r.interpretation)}
                </span>
              )}
              {isProvisional && (
                <span className="rounded border border-warn/40 bg-warn-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-warn">
                  PROVISIONAL
                </span>
              )}
            </li>
          );
        })}
        {/* Never truncate silently: a list that hides four medications reads as a complete list. */}
        {visible.length > 8 && (
          <li className="py-2 text-xs text-ink-4">
            and {visible.length - 8} more
          </li>
        )}
        {visible.length === 0 && (
          <li className="py-3 text-xs text-ink-4">None.</li>
        )}
      </ul>
    </section>
  );
}
