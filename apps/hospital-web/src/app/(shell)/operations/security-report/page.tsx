import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { formatTimestamp } from "@/components/patient/patient-data";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

const actions: Record<string, string> = {
  email_changed: "Sign-in email changed",
  phone_changed: "Verified account phone changed",
  password_changed: "Password changed",
  authenticator_added: "Authenticator verified",
  authenticator_removed: "Authenticator removed",
  session_revoked: "Device session revoked",
  branding_changed: "Facility branding saved",
};
type ReportEvent = { id: string; occurred_at: string; action: string; name: string | null };

export default async function SecurityReport({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const client = await createServerSupabase();
  const facility = await selectedFacility(client);
  if (!facility) return <Banner tone="warn">Select an active facility to open its security report.</Banner>;
  const { data, error } = await client.rpc("api_read_workstation_security_report", {
    p_facility_id: facility.id, p_before: before || null,
  });
  const events = Array.isArray(data) ? data as ReportEvent[] : [];
  return <div className="space-y-6">
    <PageHeader backHref="/operations" backLabel="Back to operations" title="Facility security report" subtitle={facility.name} />
    {error ? <Banner tone="warn">The report is unavailable for this request. <Link href="/operations/security-report" className="underline">Open latest events</Link></Banner> :
      <SectionCard title="Security and branding activity" titleId="security-report"
        description="Records confirmed changes with their time and staff member. Contact destinations and credentials are private.">
        {events.length ? <ol className="divide-y divide-line">{events.map(event => <li key={event.id} className="grid gap-1 py-3 text-sm sm:grid-cols-3">
          <span className="font-semibold">{actions[event.action] ?? "Account activity"}</span>
          <span>{event.name ?? "Staff member"}</span>
          <time dateTime={event.occurred_at}>{formatTimestamp(event.occurred_at)}</time>
        </li>)}</ol> : <p className="text-sm text-ink-3">No security events on this page.</p>}
        <div className="flex gap-4 pt-4 text-sm text-accent-ink">
          {before && <Link href="/operations/security-report" className="underline">Latest events</Link>}
          {events.length === 50 && <Link href={`/operations/security-report?before=${events[49].id}`} className="underline">Older events</Link>}
        </div>
      </SectionCard>}
  </div>;
}
