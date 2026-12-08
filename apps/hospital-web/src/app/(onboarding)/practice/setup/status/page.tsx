import { formatDay } from "@/lib/clinic-time";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import { decisionReasonText, STATUS_COPY } from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import { readOnboarding, WAITING_STATES } from "../data";

export const instant = false;

const day = (value: string | null | undefined) => formatDay(value);

const STEPS = [
  { key: "submitted", label: "Application received" },
  { key: "in_review", label: "Checked against the PMDC register" },
  { key: "approved", label: "Verified: your practice is ready" },
];

export default async function PracticeSetupStatusPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await readOnboarding(supabase);
  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Your practice" title="Application status" />
        <Banner tone="warn">{refusal(error)}</Banner>
      </div>
    );
  }
  const copy = STATUS_COPY[data.status] ?? STATUS_COPY.not_started;
  const reached = STEPS.findIndex((s) => s.key === data.status);
  const action = WAITING_STATES.has(data.status)
    ? null
    : data.status === "not_started" || data.status === "needs_info" || data.status === "rejected"
      ? { href: "/practice/setup", label: data.status === "not_started" ? "Start your application" : "Update and send again" }
      : { href: "/practice/setup", label: "Go to practice setup" };

  return (
    <div className="space-y-6">
      <PageHeader kicker="Your practice" title={copy.title} subtitle={copy.body} />
      {sp.ok === "submitted" && <Banner>Your application was sent. Check this page for the reviewer&apos;s decision.</Banner>}
      {data.decision_reason && <Banner tone="warn">Reviewer&apos;s note: {decisionReasonText(data.decision_reason)}</Banner>}
      <SectionCard title="Where your application is">
        <div className="mb-4"><StatusBadge status={data.status} /></div>
        {data.status !== "not_started" && (
          <ol className="mb-4 space-y-1 text-sm text-ink-2">
            {STEPS.map((step, index) => (
              <li key={step.key} className={index <= reached ? "font-medium text-ink" : "text-ink-3"}>
                {index + 1}. {step.label}
              </li>
            ))}
          </ol>
        )}
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-ink-3">Sent</dt><dd className="text-ink-2">{day(data.submitted_at)}</dd></div>
          <div><dt className="text-xs text-ink-3">Decided</dt><dd className="text-ink-2">{day(data.decided_at)}</dd></div>
          <div><dt className="text-xs text-ink-3">PMDC registration valid until</dt><dd className="text-ink-2">{day(data.expires_at)}</dd></div>
        </dl>
        {action && (
          <Link href={action.href} className="mt-5 inline-flex rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            {action.label}
          </Link>
        )}
      </SectionCard>
    </div>
  );
}
