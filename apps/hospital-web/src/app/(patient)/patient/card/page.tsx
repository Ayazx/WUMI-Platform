import Link from "next/link";
import {
  AlertTriangle,
  Droplets,
  PhoneCall,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { MotionEnter } from "@/components/motion/motion-enter";
import { CnicReveal } from "@/components/patient/cnic-reveal";
import {
  formatCnic,
  formatPatientFullName,
  formatShortDate,
  maskCnic,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { PrintButton } from "@/components/print-button";
import { Banner } from "@/components/ui/banner";
import { CopyButton } from "@/components/ui/copy-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { encodeQrMatrix, qrMatrixToSvgPath } from "@/lib/qr-svg";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadIntake } from "../health-history/intake-data";
import { IntakeHighlights } from "../health-history/intake-views";
import { intakeHighlights } from "../health-history/summary";
import { regenerateCardToken } from "./actions";

export const instant = false;

type MedicalFactItem = {
  id: string;
  kind: string;
  code_system: string | null;
  code_code: string | null;
  code_display: string | null;
  clinical_status: string | null;
  note: string | null;
};

type MedicalInfoPayload = {
  provider_recorded?: MedicalFactItem[];
  added_by_you?: MedicalFactItem[];
};

export default async function PatientCardPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;

  const supabase = await createServerSupabase();
  const [medicalRes, intakeRes] = patient
    ? await Promise.all([supabase.rpc("api_get_my_medical_info"), loadIntake(supabase, { patientId: null })])
    : [{ data: null, error: null }, null];
  const intake = intakeRes?.intake ?? null;

  const medData = (medicalRes.data ?? {}) as MedicalInfoPayload;
  const allFacts = [
    ...(Array.isArray(medData.provider_recorded)
      ? medData.provider_recorded
      : []),
    ...(Array.isArray(medData.added_by_you) ? medData.added_by_you : []),
  ];

  // Only show an explicitly recorded ABO/Rh value. Other facts share the same coding system.
  const bloodGroups = new Set(
    allFacts.flatMap((fact) => {
      if (
        fact.kind === "allergy" ||
        ["resolved", "inactive", "entered-in-error"].includes(
          fact.clinical_status ?? "",
        )
      )
        return [];
      const display = fact.code_display?.trim() ?? "";
      const label = /^blood (?:group|type)$/i.test(display)
        ? fact.note?.trim()
        : display;
      const match =
        /^(?:blood (?:group|type)\s*[:=-]?\s*)?(AB|A|B|O)\s*([+-])$/i.exec(
          label ?? "",
        );
      return match ? [match[1].toUpperCase() + match[2]] : [];
    }),
  );
  const allergies = allFacts.filter(
    (f) =>
      f.kind === "allergy" && (f.clinical_status ?? "active") !== "resolved",
  );

  const cnicRaw =
    patient?.identifiers.find((i) => i.type === "cnic")?.value ?? null;
  const fullName = formatPatientFullName(patient, ctx?.accountName ?? ctx?.email);

  const token = patient?.card_token?.trim();
  const qrData =
    token && new TextEncoder().encode(token).length <= 106
      ? qrMatrixToSvgPath(encodeQrMatrix(token), 4)
      : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Health card"
        subtitle={
          qrData
            ? "Show this code at reception when you check in."
            : "Use your App ID for check-in or create a new card code."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {qrData && <PrintButton label="Print card" />}
            {patient && (
              <details className="max-w-sm rounded-[var(--radius-sm)] border border-line p-2 text-sm print:hidden">
                <summary className="cursor-pointer font-medium text-ink">
                  {token ? "Replace lost card" : "Create health card"}
                </summary>
                <p className="my-3 text-ink-2">
                  {token
                    ? "Replacing this card stops all earlier printed copies from working."
                    : "Create a QR code for check-in at your clinic."}
                </p>
                <form action={regenerateCardToken}>
                  <SubmitButton className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {token ? "Confirm replacement" : "Create QR code"}
                    </span>
                  </SubmitButton>
                </form>
              </details>
            )}
          </div>
        }
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "rotated" && (
        <Banner>
          Your new health card is ready. Use this code for future visits.
        </Banner>
      )}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<QrCode className="h-5 w-5" aria-hidden="true" />}
            title="Your Health Card is not active yet"
            description="Complete your patient identity or claim an existing walk-in clinic record to issue your WMH App ID and scannable QR card."
            actionHref="/patient/profile"
            actionLabel="Set up profile"
          />
        </SectionCard>
      ) : (
        <MotionEnter>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
            {/* Official Digital Health Card */}
            <section
              aria-label="Official Wumi Health digital wallet card"
              className="overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-band px-6 py-4">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised shadow-[var(--lift-sm)]"
                  >
                    <WumiLogo variant="mark" size="sm" decorative />
                  </span>
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink">
                      Wumi Health Card
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-tide">
                      Patient identification
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-success">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  <span>Active</span>
                </span>
              </div>

              {/* Card Body */}
              <div className="grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="space-y-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                      Cardholder
                    </p>
                    <p className="mt-0.5 text-2xl font-semibold tracking-tight text-ink">
                      {fullName}
                    </p>
                  </div>

                  <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                        Wumi App ID
                      </span>
                      {patient.app_id && (
                        <CopyButton
                          value={patient.app_id}
                          label="Copy Wumi App ID"
                        />
                      )}
                    </div>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums text-accent-ink">
                      {patient.app_id ?? "Pending assignment"}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Date of birth
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm tabular-nums text-ink">
                        {formatShortDate(patient.birth_date)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Gender
                      </dt>
                      <dd className="mt-0.5 text-sm capitalize text-ink">
                        {patient.gender ?? "Not specified"}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        National ID (CNIC)
                      </dt>
                      <dd className="mt-1">
                        <CnicReveal
                          masked={maskCnic(cnicRaw)}
                          full={cnicRaw ? formatCnic(cnicRaw) : null}
                        />
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* High-contrast light quiet-zone QR container (zero raw hex) */}
                <div className="order-first flex flex-col items-center sm:order-last">
                  {qrData ? (
                    <div
                      style={{ backgroundColor: "var(--qr-paper)" }}
                      className="inline-block rounded-[var(--radius-md)] border border-line-strong p-4 text-ink shadow-[var(--lift-sm)]"
                    >
                      <svg
                        viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
                        width={184}
                        height={184}
                        className="block h-[184px] w-[184px]"
                        shapeRendering="crispEdges"
                        role="img"
                        aria-label="Scannable Wumi Health patient card QR code"
                      >
                        <desc>
                          QR code encoding the patient&apos;s opaque Wumi Health
                          card token for clinic check-in and consent lookup.
                        </desc>
                        <rect
                          x="0"
                          y="0"
                          width={qrData.viewBoxSize}
                          height={qrData.viewBoxSize}
                          fill="var(--qr-paper)"
                        />
                        <path d={qrData.path} fill="var(--qr-ink)" />
                      </svg>
                    </div>
                  ) : (
                    <div className="flex h-[184px] w-[184px] items-center justify-center rounded-[var(--radius-md)] border border-dashed border-line-strong bg-sunken p-4 text-center text-xs text-ink-3">
                      {token
                        ? "Use your App ID at reception. This card token cannot be displayed as a QR code."
                        : "Choose Create health card to get a code."}
                    </div>
                  )}
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    Scan at reception desk
                  </p>
                </div>
              </div>

              {/* Critical Clinical Alert Strip: Blood Group & Allergies */}
              <div className="grid gap-3 border-t border-line bg-sunken/50 px-6 py-4 sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <Droplets
                    className="mt-0.5 h-4 w-4 shrink-0 text-tide"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                      Blood group
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {medicalRes.error
                        ? "Unavailable"
                        : bloodGroups.size === 1
                          ? [...bloodGroups][0]
                          : bloodGroups.size > 1
                            ? "Conflicting entries — ask your clinician"
                            : "Not recorded"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      allergies.length > 0 ? "text-danger" : "text-ink-4"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                      Active allergies
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {medicalRes.error
                        ? "Unavailable"
                        : allergies.length > 0
                          ? // The clinic's record and the patient's own report can name the same allergy.
                            [
                              ...new Set(
                                allergies.map(
                                  (a) =>
                                    a.code_display ||
                                    a.note ||
                                    "Recorded allergy",
                                ),
                              ),
                            ].join(", ")
                          : // "None reported" read as "no known allergies" before the patient had answered.
                            ((intake && intakeHighlights(intake).find((h) => h.key === "allergies")?.text) ?? "Not answered yet")}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Companion details */}
            <div className="space-y-6">
              <SectionCard
                title="Emergency contact"
                titleId="card-emergency-heading"
                action={
                  <Link
                    href="/patient/profile?section=contact"
                    className="print:hidden text-xs font-medium text-accent-ink hover:underline"
                  >
                    Edit
                  </Link>
                }
              >
                {patient.emergency_contact ? (
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-sunken text-tide">
                      <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {patient.emergency_contact.name || "Emergency contact"}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-2">
                        {patient.emergency_contact.phone || "No phone saved"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-3">
                    No emergency contact saved yet. Add a trusted person on your{" "}
                    <Link
                      href="/patient/profile?section=contact"
                      className="font-medium text-accent-ink hover:underline"
                    >
                      My profile
                    </Link>{" "}
                    page so emergency teams know who to reach.
                  </p>
                )}
              </SectionCard>

              {intake && (
                <SectionCard
                  title="Medical profile"
                  titleId="card-medical-profile-heading"
                  description="Reported by you until a clinician confirms it."
                  action={
                    <Link
                      href="/patient/profile?section=medical"
                      className="print:hidden text-xs font-medium text-accent-ink hover:underline"
                    >
                      View and edit
                    </Link>
                  }
                >
                  {/* Allergies are already on the card strip. */}
                  <IntakeHighlights intake={intake} omit={["allergies"]} />
                </SectionCard>
              )}

              <SectionCard
                title="How your QR stays private"
                titleId="card-privacy-heading"
              >
                <ul className="space-y-2.5 text-xs leading-relaxed text-ink-2">
                  <li>
                    The QR encodes only an opaque token — never your name, CNIC,
                    or medical history.
                  </li>
                  <li>
                    Scanning identifies your record at check-in. Your clinic
                    still follows your{" "}
                    <Link
                      href="/patient/consents"
                      className="font-medium text-accent-ink hover:underline"
                    >
                      record sharing
                    </Link>{" "}
                    rules.
                  </li>
                  <li>
                    Lost a printed card? Use{" "}
                    <strong className="font-semibold text-ink">
                      Replace lost card
                    </strong>{" "}
                    above to invalidate old copies immediately.
                  </li>
                </ul>
              </SectionCard>
            </div>
          </div>
        </MotionEnter>
      )}
    </div>
  );
}
