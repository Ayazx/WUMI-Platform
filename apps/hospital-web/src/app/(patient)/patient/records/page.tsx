import { Download, FileHeart } from "lucide-react";
import { type CarePlanRecord } from "@/components/care-plans-panel";
import { type CertificateRecord } from "@/components/certificates-panel";
import { type ImmunizationRecord } from "@/components/immunizations-panel";
import { MotionEnter } from "@/components/motion/motion-enter";
import { PatientCarePlansCard } from "@/components/patient/patient-care-plans-card";
import {
  PatientCertificatesCard,
  type PatientCertificateItem,
} from "@/components/patient/patient-certificates-card";
import { readCachedPatientContext } from "@/components/patient/patient-data";
import { PatientImmunizationsCard } from "@/components/patient/patient-immunizations-card";
import {
  PatientReferralsCard,
  parsePatientReferrals,
  type PatientReferralRow,
} from "@/components/patient/patient-referrals-card";
import {
  PatientTimeline,
  type TimelineCategory,
  type TimelineEvent,
} from "@/components/patient-timeline";
import { PrintButton } from "@/components/print-button";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type LongitudinalEventRow = {
  id: string;
  event_type?: string | null;
  category?: string | null;
  occurred_at?: string | null;
  title?: string | null;
  status?: string | null;
  facility_name?: string | null;
  is_vaulted?: boolean;
  details?: Record<string, unknown> | null;
};

type LegacyTimelineRow = {
  id?: string;
  entry_type?: string | null;
  occurred_at?: string | null;
  title?: string | null;
  summary?: string | null;
  status?: string | null;
  facility_name?: string | null;
  is_vaulted?: boolean;
};

function mapCategory(
  rawType: string | null | undefined,
  rawCat: string | null | undefined,
): TimelineCategory {
  const token = `${rawType ?? ""} ${rawCat ?? ""}`.toLowerCase();
  if (token.includes("lab") || token.includes("diagnostic")) return "lab";
  if (token.includes("med") || token.includes("rx") || token.includes("prescription")) {
    return "rx";
  }
  if (token.includes("vital") || token.includes("observation")) return "vital";
  if (token.includes("consent") || token.includes("vault")) return "consent";
  return "encounter";
}

function summarizeDetails(row: LongitudinalEventRow): string {
  if (row.is_vaulted) {
    return "Stored in your Privacy Vault. Unlock your vault to inspect details.";
  }
  const bits: string[] = [];
  if (row.facility_name) bits.push(row.facility_name);
  const details = row.details ?? {};
  if (typeof details.diagnosis_display === "string" && details.diagnosis_display) {
    bits.push(details.diagnosis_display);
  }
  if (typeof details.dosage_text === "string" && details.dosage_text) {
    bits.push(details.dosage_text);
  }
  if (typeof details.value_quantity === "number") {
    const unit = typeof details.value_unit === "string" ? ` ${details.value_unit}` : "";
    bits.push(`${details.value_quantity}${unit}`);
  }
  if (typeof details.conclusion === "string" && details.conclusion) {
    bits.push(details.conclusion);
  }
  return bits.join(" · ");
}

export default async function PatientRecordsPage() {
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let events: TimelineEvent[] = [];
  let referrals: PatientReferralRow[] = [];
  let carePlans: CarePlanRecord[] = [];
  let immunizations: ImmunizationRecord[] = [];
  let certificates: PatientCertificateItem[] = [];
  let loadError: string | null = null;
  let totalCount = 0;

  if (patient) {
    const [longitudinalRes, referralsRes, carePlansRes, immunizationsRes, certificatesRes] =
      await Promise.all([
        supabase.rpc("api_get_patient_longitudinal_timeline", {
          p_patient_id: patient.id,
          p_organization_id: null,
          p_categories: null,
          p_limit: 100,
          p_offset: 0,
        }),
        supabase.rpc("api_list_my_referrals").then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        ),
        supabase.rpc("api_list_my_care_plans").then(
          (res) => (res.error ? { data: [] } : res),
          () => ({ data: [] }),
        ),
        supabase
          .rpc("api_list_patient_immunizations", { p_patient_id: null })
          .then(
            (res) => (res.error ? { data: [] } : res),
            () => ({ data: [] }),
          ),
        supabase
          .rpc("api_list_patient_certificates", {
            p_patient_id: null,
            p_facility_id: null,
          })
          .then(
            (res) => (res.error ? { data: [] } : res),
            () => ({ data: [] }),
          ),
      ]);

    referrals = parsePatientReferrals(referralsRes.data);
    carePlans = Array.isArray(carePlansRes.data)
      ? (carePlansRes.data as CarePlanRecord[])
      : [];
    immunizations = Array.isArray(immunizationsRes.data)
      ? (immunizationsRes.data as ImmunizationRecord[])
      : [];
    const rawCertificates = Array.isArray(certificatesRes.data)
      ? (certificatesRes.data as CertificateRecord[])
      : [];
    // Allowlist patient-visible fields only; private clinical_notes never reach patient UI.
    certificates = rawCertificates.map((c) => ({
      id: c.id,
      verification_code: c.verification_code,
      facility_id: c.facility_id,
      facility_name: c.facility_name,
      encounter_id: c.encounter_id,
      issued_by_name: c.issued_by_name,
      certificate_type: c.certificate_type,
      title: c.title,
      summary_text: c.summary_text,
      valid_from: c.valid_from,
      valid_until: c.valid_until,
      status: c.status,
      issued_at: c.issued_at,
      revoked_at: c.revoked_at,
      revocation_reason: c.revocation_reason,
      is_expired: c.is_expired,
    }));

    if (!longitudinalRes.error && longitudinalRes.data) {
      const payload = longitudinalRes.data as {
        total?: number;
        events?: LongitudinalEventRow[];
      };
      const rows = Array.isArray(payload.events) ? payload.events : [];
      totalCount = Number(payload.total ?? rows.length);
      events = rows.map((row, idx) => ({
        id: row.id || `event-${idx}`,
        category: mapCategory(row.event_type, row.category),
        title: row.title || "Clinical entry",
        detail: summarizeDetails(row),
        status: row.status || "final",
        timestamp: row.occurred_at || "",
      }));
    } else {
      // Fallback to api_get_my_timeline
      const legacyRes = await supabase.rpc("api_get_my_timeline", {
        p_types: null,
        p_from: null,
        p_to: null,
        p_facility_id: null,
        p_limit: 100,
        p_offset: 0,
      });

      if (legacyRes.error) {
        loadError = longitudinalRes.error?.message ?? legacyRes.error.message;
      } else {
        const rows = Array.isArray(legacyRes.data)
          ? (legacyRes.data as LegacyTimelineRow[])
          : [];
        totalCount = rows.length;
        events = rows.map((row, idx) => ({
          id: row.id || `legacy-${idx}`,
          category: mapCategory(row.entry_type, null),
          title: row.title || "Clinical entry",
          detail: [row.facility_name, row.summary].filter(Boolean).join(" · "),
          status: row.status || "final",
          timestamp: row.occurred_at || "",
        }));
      }
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Longitudinal Health Record"
        title="Medical Timeline"
        subtitle="Every clinical encounter, vital observation, lab report, prescription, and consent update across participating Wumi facilities."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton label="Print health summary" />
            {patient && (
              <a
                href="/api/patients/me/export"
                download="wumi-health-record-fhir.json"
                className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download FHIR R4 Bundle</span>
              </a>
            )}
          </div>
        }
      />

      {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<FileHeart className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to view your longitudinal timeline and export a FHIR R4 bundle."
            actionHref="/patient/profile"
            actionLabel="Go to Profile & Claim"
          />
        </SectionCard>
      ) : (
        <div className="space-y-6">
          <PatientCarePlansCard plans={carePlans} />
          <PatientImmunizationsCard immunizations={immunizations} />
          <PatientCertificatesCard certificates={certificates} />
          <MotionEnter delayMs={40}>
            <PatientReferralsCard
              referrals={referrals}
              titleId="records-referrals-heading"
            />
          </MotionEnter>
          <MotionEnter delayMs={80}>
            <SectionCard
              title="Chronological record"
              titleId="timeline-heading"
              description={`Showing ${events.length} of ${totalCount} recorded items. Filter by clinical category below.`}
            >
              <PatientTimeline events={events} />
            </SectionCard>
          </MotionEnter>
        </div>
      )}
    </div>
  );
}
