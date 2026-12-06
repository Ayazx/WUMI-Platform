import type { Metadata } from "next";
import Link from "next/link";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";

export const metadata: Metadata = { title: "Register a clinic, hospital or lab" };

const link =
  "inline-flex w-full items-center justify-center rounded-[var(--radius-sm)] px-4 py-2.5 text-sm font-semibold transition-colors duration-150";

export default function JoinOrganizationPage() {
  return (
    <AuthPortalShell
      eyebrow="FOR CLINICS, HOSPITALS AND LABS"
      heading="Bring your whole team to Wumi."
      subcopy="For facilities with more than one doctor, or with reception, nursing, lab or pharmacy staff. A Wumi reviewer checks your legal registration before the facility goes live."
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-md)] sm:p-8">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">Wumi Health</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">Register an organization</h1>
        <section aria-labelledby="org-need" className="mt-5 space-y-2 text-sm text-ink-2">
          <h2 id="org-need" className="text-sm font-semibold text-ink">What you need</h2>
          <ul className="list-disc space-y-1 ps-5">
            <li>The organization&apos;s legal registration (for example SECP, PHC or a healthcare commission licence).</li>
            <li>The address and type of your first facility.</li>
            <li>An email account for the person who will administer it.</li>
          </ul>
        </section>
        <section aria-labelledby="org-steps" className="mt-5 space-y-2 text-sm text-ink-2">
          <h2 id="org-steps" className="text-sm font-semibold text-ink">What happens next</h2>
          <ol className="list-decimal space-y-1 ps-5">
            <li>Create your account, then fill in the organization application.</li>
            <li>A Wumi reviewer verifies the registration.</li>
            <li>Once approved, you become the facility administrator and can invite your staff.</li>
          </ol>
        </section>
        <div className="mt-6 space-y-3 border-t border-line pt-5">
          <Link href="/register" className={`${link} bg-accent text-accent-fg hover:bg-accent-hover`}>Create an account</Link>
          <Link href="/onboarding/register-organization" className={`${link} border border-line-strong text-ink-2 hover:bg-hover`}>
            I have an account: start the application
          </Link>
        </div>
        <p className="mt-6 border-t border-line pt-4 text-xs text-ink-3">
          Working on your own? <Link href="/join" className="font-medium text-accent-ink hover:underline">Join as a solo doctor or dentist</Link> instead.
        </p>
      </div>
    </AuthPortalShell>
  );
}
