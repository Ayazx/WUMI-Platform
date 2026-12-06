import Link from "next/link";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import type { PracticeType } from "@/lib/practitioner-onboarding";
import { JoinForm } from "./join-form";

const COPY: Record<PracticeType, { eyebrow: string; heading: string; subcopy: string; examples: string; degree: string }> = {
  medical: {
    eyebrow: "FOR SPECIALIST DOCTORS",
    heading: "Run your own clinic on Wumi.",
    subcopy: "For PMDC-registered specialists with a solo practice: appointments, records, prescriptions and billing in one place, and a verified profile patients can book.",
    examples: "for example cardiology, dermatology, paediatrics or psychiatry",
    degree: "MBBS degree",
  },
  dental: {
    eyebrow: "FOR SPECIALIST DENTISTS",
    heading: "Run your own dental practice on Wumi.",
    subcopy: "For PMDC-registered dental specialists with a solo practice: dental charting, appointments, billing and stock, and a verified profile patients can book.",
    examples: "orthodontics, periodontology, prosthodontics, operative dentistry, family dentistry or oral and maxillofacial surgery",
    degree: "BDS degree",
  },
};

export function PractitionerJoinPage({ practiceType }: { practiceType: PracticeType }) {
  const copy = COPY[practiceType];
  return (
    <AuthPortalShell eyebrow={copy.eyebrow} heading={copy.heading} subcopy={copy.subcopy}>
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-md)] sm:p-8">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">Wumi Health</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
          Join as a {practiceType === "dental" ? "dentist" : "doctor"}
        </h1>

        <section aria-labelledby="join-need" className="mt-5 space-y-2 text-sm text-ink-2">
          <h2 id="join-need" className="text-sm font-semibold text-ink">What you need</h2>
          <ul className="list-disc space-y-1 ps-5">
            <li>Your PMDC registration number and certificate.</li>
            <li>At least one PMDC-registered specialty ({copy.examples}), with the qualification behind it.</li>
            <li>Your {copy.degree} and your CNIC number. We keep only a one-way fingerprint of the CNIC, never the number.</li>
          </ul>
        </section>

        <section aria-labelledby="join-steps" className="mt-5 space-y-2 text-sm text-ink-2">
          <h2 id="join-steps" className="text-sm font-semibold text-ink">What happens next</h2>
          <ol className="list-decimal space-y-1 ps-5">
            <li>Create your account and send your PMDC details (about 10 minutes).</li>
            <li>A Wumi reviewer checks your registration and specialty on the PMDC register, usually within two working days.</li>
            <li>Once you are verified, your practice is ready: set your hours, fee and services, then send your profile for publication.</li>
          </ol>
        </section>

        <div className="mt-6 border-t border-line pt-5">
          <JoinForm practiceType={practiceType} />
        </div>

        <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>Already applied?</span>
          <Link href="/practice/setup" className="font-medium text-accent-ink hover:underline">Sign in to your practice</Link>
        </p>
      </div>
    </AuthPortalShell>
  );
}
