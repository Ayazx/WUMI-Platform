import { Download, FileHeart } from "lucide-react";
import { type CarePlanRecord } from "@/components/care-plans-panel";
import { type CertificateRecord } from "@/components/certificates-panel";
import { type ImmunizationRecord } from "@/components/immunizations-panel";
import { PatientSections } from "@/components/patient/patient-sections";
import Link from "next/link";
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
  is_provisional?: boolean;
  details?: Record<string, unknown> | null;
};

type LegacyTimelineRow = {
  resource_id?: string;
  id?: string;
  entry_type?: string | null;
  occurred_at?: string | null;
  title?: string | null;
  summary?: string | null;
  status?: string | null;
  facility_name?: string | null;
  is_vaulted?: boolean;
  is_provisional?: boolean;
};

function mapCategory(
  rawType: string | null | undefined,
  rawCat: string | null | undefined,
): TimelineCategory {
  const token = `${rawType ?? ""} ${rawCat ?? ""}`.toLowerCase();
  if (token.includes("lab") || token.includes("diagnostic")) return "lab";
  if (
    token.includes("med") ||
    token.includes("rx") ||
    token.includes("prescription")
  ) {
    return "rx";
  }
  if (token.includes("vital") || token.includes("observation")) return "vital";
  if (token.includes("consent") || token.includes("vault")) return "consent";
  return "encounter";
}

function summarizeDetails(row: LongitudinalEventRow): string {
  if (row.is_vaulted) {
    return "This item is stored in your privacy vault.";
  }
  const bits: string[] = [];
  if (row.facility_name) bits.push(row.facility_name);
  const details = row.details ?? {};
  if (
    typeof details.diagnosis_display === "string" &&
    details.diagnosis_display
  ) {
    bits.push(details.diagnosis_display);
  }
  if (typeof details.dosage_text === "string" && details.dosage_text) {
    bits.push(details.dosage_text);
  }
  if (typeof details.value_quantity === "number") {
    const unit =
      typeof details.value_unit === "string" ? ` ${details.value_unit}` : "";
    bits.push(`${details.value_quantity}${unit}`);
  }
  if (typeof details.conclusion === "string" && details.conclusion) {
    bits.push(details.conclusion);
  }
  return bits.join(" · ");
}

const PAGE_SIZE = 100;

export default async function PatientRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    certificate?: string;
    section?: string;
  }>;
}) {
  const params = await searchParams;
  const requestedPage = Number(params.page ?? "1");
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= 1_000_000
      ? requestedPage
      : 1;
  const offset = (page - 1) * PAGE_SIZE;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let events: TimelineEvent[] = [];
  let referrals: PatientReferralRow[] = [];
  let carePlans: CarePlanRecord[] = [];
  let immunizations: ImmunizationRecord[] = [];
  let certificates: PatientCertificateItem[] = [];
  let loadError: string | null = null;
  let totalCount: number | null = null;
  let hasOlder = false;
  let plansAvailable = true;
  let referralsAvailable = true;
  let vaccinationsAvailable = true;
  let certificatesAvailable = true;

  if (patient) {
    const [
      longitudinalRes,
      referralsRes,
      carePlansRes,
      immunizationsRes,
      certificatesRes,
    ] = await Promise.all([
      supabase.rpc("api_get_patient_longitudinal_timeline", {
        p_patient_id: patient.id,
        p_organization_id: null,
        p_categories: null,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      }),
      supabase.rpc("api_list_my_referrals").then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
      supabase.rpc("api_list_my_care_plans").then(
        (res) => (res.error ? { data: null } : res),
        () => ({ data: null }),
      ),
      supabase
        .rpc("api_list_patient_immunizations", { p_patient_id: null })
        .then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        ),
      supabase
        .rpc("api_list_patient_certificates", {
          p_patient_id: null,
          p_facility_id: null,
        })
        .then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        ),
    ]);

    plansAvailable = Array.isArray(carePlansRes.data);
    referralsAvailable = referralsRes.data != null;
    vaccinationsAvailable = Array.isArray(immunizationsRes.data);
    certificatesAvailable = Array.isArray(certificatesRes.data);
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
      totalCount = typeof payload.total === "number" ? payload.total : null;
      hasOlder =
        totalCount !== null
          ? offset + rows.length < totalCount
          : rows.length === PAGE_SIZE;
      events = rows.map((row, idx) => ({
        id: row.id || `event-${idx}`,
        category: mapCategory(row.event_type, row.category),
        title: row.is_vaulted
          ? "Protected record"
          : row.title || "Record entry",
        detail: summarizeDetails(row),
        status: row.is_vaulted ? "" : row.status || "",
        provisional: !row.is_vaulted && row.is_provisional === true,
        href: row.is_vaulted ? "/patient/consents#vault-heading" : undefined,
        timestamp: row.occurred_at || "",
      }));
    } else {
      // Fallback to api_get_my_timeline
      const legacyRes = await supabase.rpc("api_get_my_timeline", {
        p_types: null,
        p_from: null,
        p_to: null,
        p_facility_id: null,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });

      if (legacyRes.error) {
        loadError = longitudinalRes.error?.message ?? legacyRes.error.message;
      } else {
        const rows = Array.isArray(legacyRes.data)
          ? (legacyRes.data as LegacyTimelineRow[])
          : [];
        hasOlder = rows.length === PAGE_SIZE;
        events = rows.map((row, idx) => ({
          id: row.resource_id || row.id || `legacy-${idx}`,
          category: mapCategory(row.entry_type, null),
          title: row.is_vaulted
            ? "Protected record"
            : row.title || "Record entry",
          detail: row.is_vaulted
            ? "This item is stored in your privacy vault."
            : [row.facility_name, row.summary].filter(Boolean).join(" · "),
          status: row.is_vaulted ? "" : row.status || "",
          provisional: !row.is_vaulted && row.is_provisional === true,
          href: row.is_vaulted ? "/patient/consents#vault-heading" : undefined,
          timestamp: row.occurred_at || "",
        }));
      }
    }
  }

  if (params.certificate) {
    const certificate = certificates.find(
      (item) => item.id === params.certificate && item.status === "issued",
    );
    return (
      <div className="space-y-5">
        <PageHeader
          title="Medical certificate"
          actions={
            <Link
              href="/patient/records?section=certificates"
              className="text-sm font-semibold text-accent-ink print:hidden"
            >
              Back to certificates
            </Link>
          }
        />
        {certificate ? (
          <PatientCertificatesCard certificates={[certificate]} individual />
        ) : (
          <Banner tone="warn">This certificate is unavailable.</Banner>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <PageHeader
        title="My records"
        subtitle="Browse your visits, care plans, vaccinations and certificates."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {patient && <PrintButton label="Print this section" />}
            {patient && (
              <a
                href="/api/patients/me/export"
                download="wumi-health-record-fhir.json"
                className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hover"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Download my record{" "}
                  <span className="font-normal">(FHIR R4 JSON)</span>
                </span>
              </a>
            )}
          </div>
        }
      />

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<FileHeart className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Link your clinic record to see your health history."
            actionHref="/patient/profile"
            actionLabel="Link my record"
          />
        </SectionCard>
      ) : (
        <PatientSections
          key={params.section ?? "records"}
          initialSection={
            params.section === "certificates" ? "certificates" : "timeline"
          }
          label="Record sections"
          sections={[
            {
              key: "timeline",
              label: "Timeline",
              content: (
                <SectionCard
                  title="Timeline"
                  titleId="timeline-heading"
                  description={
                    events.length
                      ? `Entries ${offset + 1}–${offset + events.length}${totalCount == null ? "" : " of " + totalCount}. Filters apply to this page.`
                      : undefined
                  }
                >
                  {loadError ? (
                    <Banner tone="warn">{refusal(loadError)}</Banner>
                  ) : (
                    <PatientTimeline events={events} />
                  )}
                  {(page > 1 || hasOlder) && (
                    <nav
                      aria-label="Timeline pages"
                      className="mt-5 flex flex-wrap gap-4 text-sm text-accent-ink print:hidden"
                    >
                      {page > 1 && (
                        <Link href={`/patient/records?page=${page - 1}`}>
                          Newer entries
                        </Link>
                      )}
                      {hasOlder && (
                        <Link href={`/patient/records?page=${page + 1}`}>
                          Older entries
                        </Link>
                      )}
                    </nav>
                  )}
                </SectionCard>
              ),
            },
            {
              key: "care",
              label: "Plans & referrals",
              content: (
                <>
                  {plansAvailable ? (
                    <PatientCarePlansCard plans={carePlans} />
                  ) : (
                    <Banner tone="warn">Care plans could not be loaded.</Banner>
                  )}
                  {referralsAvailable ? (
                    <PatientReferralsCard
                      referrals={referrals}
                      titleId="records-referrals-heading"
                    />
                  ) : (
                    <Banner tone="warn">Referrals could not be loaded.</Banner>
                  )}
                </>
              ),
            },
            {
              key: "vaccinations",
              label: "Vaccinations",
              content: vaccinationsAvailable ? (
                <PatientImmunizationsCard immunizations={immunizations} />
              ) : (
                <Banner tone="warn">Vaccinations could not be loaded.</Banner>
              ),
            },
            {
              key: "certificates",
              label: "Certificates",
              content: certificatesAvailable ? (
                <PatientCertificatesCard certificates={certificates} />
              ) : (
                <Banner tone="warn">Certificates could not be loaded.</Banner>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
