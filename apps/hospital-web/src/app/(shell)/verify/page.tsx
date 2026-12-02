import Link from "next/link";
import {
  BadgeCheck,
  Ban,
  Building2,
  CalendarClock,
  FileSearch,
  Search,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import type {
  CertificateStatus,
  CertificateType,
} from "@/components/certificates-panel";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { CopyButton } from "@/components/ui/copy-button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

const CERTIFICATE_TYPE_LABELS: Record<CertificateType, string> = {
  sick_leave: "Sick leave",
  medical_fitness: "Medical fitness",
  discharge_summary: "Discharge summary",
  vaccination_certificate: "Vaccination certificate",
  referral_letter: "Referral letter",
};

type VerifyCertificatePayload =
  | {
      found: false;
      valid: false;
    }
  | {
      found: true;
      valid: boolean;
      verification_code: string;
      status: CertificateStatus;
      certificate_type: CertificateType;
      facility_name: string;
      issued_at: string;
      valid_from: string;
      valid_until: string | null;
      is_expired: boolean;
    };

function parseVerificationPayload(raw: unknown): VerifyCertificatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.found !== true) {
    return { found: false, valid: false };
  }
  const code = typeof rec.verification_code === "string" ? rec.verification_code : "";
  const status: CertificateStatus = rec.status === "revoked" ? "revoked" : "issued";
  const certType = (
    typeof rec.certificate_type === "string" && rec.certificate_type in CERTIFICATE_TYPE_LABELS
      ? rec.certificate_type
      : "medical_fitness"
  ) as CertificateType;

  return {
    found: true,
    valid: rec.valid === true,
    verification_code: code,
    status,
    certificate_type: certType,
    facility_name: typeof rec.facility_name === "string" ? rec.facility_name : "Wumi Health Facility",
    issued_at: typeof rec.issued_at === "string" ? rec.issued_at : "",
    valid_from: typeof rec.valid_from === "string" ? rec.valid_from : "",
    valid_until: typeof rec.valid_until === "string" ? rec.valid_until : null,
    is_expired: rec.is_expired === true,
  };
}

export default async function VerifyCertificatePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const sp = await searchParams;
  const rawCode = (sp.code ?? "").trim().toUpperCase();

  let result: VerifyCertificatePayload | null = null;
  let verifyError: string | null = null;

  if (rawCode) {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("api_verify_medical_certificate", {
      p_verification_code: rawCode,
    });
    if (error) {
      verifyError = error.message;
    } else {
      result = parseVerificationPayload(data);
    }
  }

  const outcome =
    result === null
      ? null
      : !result.found
        ? "not_found"
        : result.status === "revoked"
          ? "revoked"
          : result.is_expired || !result.valid
            ? "expired"
            : "verified";

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Zero-PHI Authenticity Check"
        title="Verify certificate"
        subtitle="Confirm whether a Wumi Health digital medical certificate is genuine and currently valid without revealing patient identity or clinical notes."
      />

      <SectionCard
        title="Lookup by verification code"
        titleId="verify-lookup-heading"
        description="Enter the WMC-XXXXXXXX code printed on the certificate or scanned from its QR code."
      >
        <form method="GET" action="/verify" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="verify-code-input"
              className="mb-1 block text-xs font-semibold text-ink-2"
            >
              Verification code
            </label>
            <input
              id="verify-code-input"
              name="code"
              type="text"
              defaultValue={rawCode}
              placeholder="WMC-XXXXXXXX"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 font-mono text-sm uppercase tracking-wider text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Verify code</span>
            </button>
            {rawCode && (
              <Link
                href="/verify"
                className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              >
                Clear
              </Link>
            )}
          </div>
        </form>
      </SectionCard>

      {verifyError && <Banner tone="warn">{refusal(verifyError)}</Banner>}

      {outcome && result && (
        <MotionEnter>
          <section
            aria-labelledby="verify-result-heading"
            className="rounded-[var(--radius-lg)] border border-line-strong bg-raised p-6 shadow-[var(--lift-sm)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border ${
                    outcome === "verified"
                      ? "border-success/35 bg-success-surface text-success"
                      : outcome === "expired"
                        ? "border-warn/35 bg-warn-surface text-warn"
                        : "border-danger/35 bg-danger-surface text-danger"
                  }`}
                >
                  {outcome === "verified" ? (
                    <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                  ) : outcome === "expired" ? (
                    <TriangleAlert className="h-5 w-5" aria-hidden="true" />
                  ) : outcome === "revoked" ? (
                    <Ban className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2 id="verify-result-heading" className="text-base font-semibold text-ink">
                    {outcome === "verified"
                      ? "Verified active certificate"
                      : outcome === "expired"
                        ? "Certificate expired"
                        : outcome === "revoked"
                          ? "Certificate revoked"
                          : "Certificate not found"}
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-3">
                    {outcome === "verified"
                      ? "This code matches a genuine, active medical certificate in the Wumi Health registry."
                      : outcome === "expired"
                        ? "This certificate was genuinely issued by the facility below, but its validity period has ended."
                        : outcome === "revoked"
                          ? "The issuing facility has revoked this certificate. Do not accept it as valid."
                          : `No medical certificate matches code ${rawCode}. Double-check the characters after WMC- and try again.`}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] ${
                  outcome === "verified"
                    ? "border-success/35 bg-success-surface text-success"
                    : outcome === "expired"
                      ? "border-warn/35 bg-warn-surface text-warn"
                      : "border-danger/35 bg-danger-surface text-danger"
                }`}
              >
                {outcome === "verified"
                  ? "Verified"
                  : outcome === "expired"
                    ? "Expired"
                    : outcome === "revoked"
                      ? "Revoked"
                      : "Not found"}
              </span>
            </div>

            {result.found && (
              <dl className="mt-5 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    Verification code
                  </dt>
                  <dd className="mt-1.5 flex items-center gap-2">
                    <code className="font-mono text-sm font-semibold text-ink">
                      {result.verification_code}
                    </code>
                    <CopyButton
                      value={result.verification_code}
                      label="Copy verification code"
                    />
                  </dd>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                    Issuing facility
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-ink">
                    {result.facility_name}
                  </dd>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Certificate type
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-ink">
                    {CERTIFICATE_TYPE_LABELS[result.certificate_type]}
                  </dd>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    <CalendarClock className="h-3 w-3" aria-hidden="true" />
                    Valid from
                  </dt>
                  <dd className="mt-1.5 font-mono text-sm tabular-nums text-ink">
                    {result.valid_from}
                  </dd>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    <CalendarClock className="h-3 w-3" aria-hidden="true" />
                    Valid until
                  </dt>
                  <dd className="mt-1.5 font-mono text-sm tabular-nums text-ink">
                    {result.valid_until ?? "Open-ended"}
                  </dd>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                    Issued on
                  </dt>
                  <dd className="mt-1.5 font-mono text-sm tabular-nums text-ink">
                    {result.issued_at ? result.issued_at.slice(0, 10) : "—"}
                  </dd>
                </div>
              </dl>
            )}

            <p className="mt-5 border-t border-line pt-3.5 text-xs text-ink-3">
              Zero-PHI attestation: verification lookups intentionally omit patient name, CNIC,
              clinical summary, and private notes. Every check is recorded in the audit log.
            </p>
          </section>
        </MotionEnter>
      )}

      {!rawCode && !verifyError && (
        <SectionCard>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
              <FileSearch className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-1 text-xs leading-relaxed text-ink-2">
              <h2 className="text-sm font-semibold text-ink">How zero-PHI verification works</h2>
              <p>
                Scanning a certificate QR code opens this page with the{" "}
                <code className="font-mono text-ink">WMC-XXXXXXXX</code> code pre-filled. The
                registry confirms authenticity, issuing facility, certificate type, and validity
                window without exposing protected health information.
              </p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
