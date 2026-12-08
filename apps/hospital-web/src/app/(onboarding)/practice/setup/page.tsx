import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { decisionReasonText, isDentalSpecialty, nextSetupStep, SETUP_STEPS, STATUS_COPY, type PracticeType } from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import { CredentialForm } from "./credential-form";
import { readBookableSpecialties, readOnboarding, readPractitionerDraft, VERIFIED_STATES, WAITING_STATES } from "./data";

export const instant = false;

export default async function PracticeSetupPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await readOnboarding(supabase);

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Your practice" title="Practice setup" />
        <Banner tone="warn">{refusal(error)}</Banner>
      </div>
    );
  }
  if (WAITING_STATES.has(data.status)) redirect("/practice/setup/status");

  if (VERIFIED_STATES.has(data.status)) {
    const copy = STATUS_COPY[data.status];
    const done = new Map(data.setup_checklist.map((item) => [item.key, item.done]));
    const next = nextSetupStep(data.setup_checklist);
    return (
      <div className="space-y-6">
        <PageHeader kicker="Your practice" title={copy.title} subtitle={copy.body} />
        {data.status !== "approved" && (
          <Banner tone="warn">
            {data.decision_reason ? `Reason: ${decisionReasonText(data.decision_reason)} ` : ""}
            <Link href="/practice/setup/status" className="font-medium underline">See details</Link>
          </Banner>
        )}
        <SectionCard title="Setup checklist" description="Patients can book you once your profile is published.">
          <ol className="space-y-2">
            {SETUP_STEPS.map((step) => {
              const finished = step.key === "preview" ? done.get("publish") === true : done.get(step.key) === true;
              return (
                <li key={step.key}>
                  <Link
                    href={`/practice/setup/${step.key}`}
                    className="flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2 text-sm text-ink-2 hover:bg-hover"
                  >
                    {finished ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Done" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-ink-3" aria-label="Not done" />
                    )}
                    <span className={step.key === next ? "font-semibold text-ink" : ""}>{step.label}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {next && data.status === "approved" && (
            <Link
              href={`/practice/setup/${next}`}
              className="mt-4 inline-flex rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
            >
              Continue setup
            </Link>
          )}
          {data.profile_publish_status && (
            <p className="mt-4 text-xs text-ink-3">Profile status: {data.profile_publish_status.replace(/_/g, " ")}</p>
          )}
        </SectionCard>
        <p className="text-sm text-ink-3">
          Your daily work (appointments, patients, billing) is in the <Link href="/" className="font-medium text-accent-ink hover:underline">workstation</Link>.
        </p>
      </div>
    );
  }

  // not_started, needs_info or rejected: the credential form.
  if (data.status === "not_started" && !data.eligible) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Your practice" title="This account cannot apply as a solo practitioner" />
        <Banner tone="warn">
          {refusal("not_pending_practitioner")} <Link href="/join" className="font-medium underline">Go to Join</Link>
        </Banner>
      </div>
    );
  }
  // wave13:integration: after email confirmation the ?type= from /join is gone; fall back to what the applicant chose at sign-up.
  const signedUpAs = (await supabase.auth.getUser()).data.user?.user_metadata?.role_request_reason === "solo_practice:dental" ? "dental" : "medical";
  const practiceType: PracticeType =
    data.practice_type ?? (sp.type ? (sp.type === "dental" ? "dental" : "medical") : signedUpAs);
  const [all, draft] = await Promise.all([
    readBookableSpecialties(supabase),
    data.status === "needs_info" || data.status === "rejected" ? readPractitionerDraft(supabase) : null,
  ]);
  const specialties = all.filter((s) => (practiceType === "dental") === isDentalSpecialty(s.code));
  const copy = STATUS_COPY[data.status] ?? STATUS_COPY.not_started;

  return (
    <div className="space-y-6">
      <PageHeader kicker="Your practice" title={copy.title} subtitle={copy.body} />
      {data.decision_reason && (
        <Banner tone="warn">Reviewer&apos;s note: {decisionReasonText(data.decision_reason)}</Banner>
      )}
      {!data.practice_type && (
        <p className="text-sm text-ink-3">
          Applying as a {practiceType === "dental" ? "dentist" : "doctor"}.{" "}
          <Link href={`/practice/setup?type=${practiceType === "dental" ? "medical" : "dental"}`} className="font-medium text-accent-ink hover:underline">
            I am a {practiceType === "dental" ? "doctor" : "dentist"} instead
          </Link>
        </p>
      )}
      <SectionCard>
        <CredentialForm practiceType={practiceType} specialties={specialties} requestId={crypto.randomUUID()} draft={draft} />
      </SectionCard>
    </div>
  );
}
