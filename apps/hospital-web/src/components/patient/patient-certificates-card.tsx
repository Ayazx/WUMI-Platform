import { CalendarClock, ShieldCheck, TriangleAlert } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { MotionEnter } from "@/components/motion/motion-enter";
import { CopyButton } from "@/components/ui/copy-button";
import Link from "next/link";
import { certificatePeriod, certificateToday } from "@/lib/certificate-validity";
import { PrintButton } from "@/components/print-button";
import { encodeQrMatrix, qrMatrixToSvgPath } from "@/lib/qr-svg";
import type {
  CertificateRecord,
  CertificateType,
} from "@/components/certificates-panel";

const TYPE_LABELS: Record<CertificateType, string> = {
  sick_leave: "Sick leave",
  medical_fitness: "Medical fitness",
  discharge_summary: "Discharge summary",
  vaccination_certificate: "Vaccination certificate",
  referral_letter: "Referral letter",
};

const VERIFY_BASE_URL = "https://app.wumihealth.com/verify";

export type PatientCertificateItem = Omit<
  CertificateRecord,
  "clinical_notes" | "patient_id" | "summary_text"
> & {
  summary_text?: string | null;
};

type PatientCertificatesCardProps = {
  /** Patient-visible rows only. Never pass private clinical_notes to patient UI. */
  certificates: PatientCertificateItem[];
  /** Optional Karachi calendar date (YYYY-MM-DD). */
  todayIso?: string;
  individual?: boolean;
};

function VerificationQr({ code }: { code: string }) {
  const url = `${VERIFY_BASE_URL}?code=${encodeURIComponent(code)}`;
  if (new TextEncoder().encode(url).length > 106)
    return (
      <p className="text-sm text-ink-2">
        Enter the verification code at{" "}
        <a className="underline" href={VERIFY_BASE_URL}>
          app.wumihealth.com/verify
        </a>
        .
      </p>
    );
  const qrData = qrMatrixToSvgPath(encodeQrMatrix(url), 4);
  return (
    <div
      data-theme="light"
      className="inline-block rounded-[var(--radius-sm)] border border-line-strong bg-raised p-3 text-ink"
    >
      <svg
        role="img"
        aria-label={`Verification QR code for ${code}`}
        viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
        width={144}
        height={144}
        className="block h-36 w-36"
        shapeRendering="crispEdges"
      >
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
  );
}

/** Printable Digital Certificates wallet card for /patient/records. Read-only. */
export function PatientCertificatesCard({
  certificates,
  todayIso = certificateToday(),
  individual = false,
}: PatientCertificatesCardProps) {
  const issued = certificates.filter((c) => c.status === "issued");

  return (
    <MotionEnter>
      <section
        aria-labelledby="digital-certificates-title"
        className="break-inside-avoid rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] print:shadow-none"
      >
        <div className="flex items-center gap-3">
          <WumiLogo variant="mark" size="xs" decorative />
          <div>
            <h2
              id="digital-certificates-title"
              className="text-sm font-semibold text-ink"
            >
              Digital certificates
            </h2>
            <p className="text-xs text-ink-3">
              Scan the code to confirm a certificate is genuine
            </p>
          </div>
        </div>

        {issued.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">
            You have no issued certificates. Your care team issues them here
            when needed.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {issued.map((cert) => {
              const period = cert.is_expired ? "expired" : certificatePeriod(cert.valid_from, cert.valid_until, todayIso);
              return (
                <li
                  key={cert.id}
                  className="break-inside-avoid rounded-[var(--radius-md)] border border-line bg-sunken p-4 print:break-inside-avoid"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-ink">
                        {cert.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-3">
                        {TYPE_LABELS[cert.certificate_type]}
                        {cert.facility_name ? ` · ${cert.facility_name}` : ""}
                      </p>
                    </div>
                    {period !== "current" && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 text-[10px] font-semibold text-warn">
                        <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                        {period === "expired" ? "Expired" : period === "upcoming" ? "Not yet valid" : "Check validity dates"}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <code className="rounded-[var(--radius-sm)] border border-line-strong px-2 py-1 font-mono text-xs text-ink">
                      {cert.verification_code}
                    </code>
                    <CopyButton
                      value={cert.verification_code}
                      label="Copy verification code"
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-start gap-4">
                    <VerificationQr code={cert.verification_code} />
                    <dl className="grid flex-1 grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="flex items-center gap-1 text-ink-3">
                          <CalendarClock
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          Valid from
                        </dt>
                        <dd className="mt-0.5 font-mono tabular-nums text-ink">
                          {cert.valid_from}
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1 text-ink-3">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          Valid until
                        </dt>
                        <dd className="mt-0.5 font-mono tabular-nums text-ink">
                          {cert.valid_until ?? "Open-ended"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {cert.summary_text && (
                    <p className="mt-3 text-xs leading-relaxed text-ink-2">
                      {cert.summary_text}
                    </p>
                  )}

                  <div className="mt-4 print:hidden">
                    {individual ? (
                      <PrintButton label="Print certificate" />
                    ) : (
                      <Link
                        href={`/patient/records?certificate=${encodeURIComponent(cert.id)}`}
                        className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-line-strong px-3 text-sm font-medium text-accent-ink"
                      >
                        Open printable certificate
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </MotionEnter>
  );
}
