import Link from "next/link";
import { InboxRefresh } from "@/components/inbox-refresh";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { voiceId } from "@/lib/voice-agent-runtime";
import { refreshVoiceMonitor, routeVoiceCallback } from "./actions";

export const instant = false;

const base = "/operations/communications";
const path = `${base}/voice`;
const control = "inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover";
const labels: Record<string, string> = {
  meta_calling: "WhatsApp Calling", twilio: "Twilio Voice", livekit: "LiveKit SIP",
  ringing: "Ringing", active: "Active", disambiguating: "Identity verification pending",
  transferred: "Transfer confirmed", completed: "Completed", missed: "Missed", blackout_queued: "After-hours callback",
  poor_audio: "Poor audio", after_hours_blackout: "After hours", missed_call: "Missed call",
  lost_handoff: "Staff follow-up", unverified_caller: "Identity verification required",
  book: "Book an appointment", reschedule: "Reschedule an appointment", cancel: "Cancel an appointment",
};
type Session = {
  id: string; provider: string; direction: string; status: string; started_at: string; ended_at: string | null;
  handoff_id: string | null; handoff_reason: string | null; handoff_status: string | null;
  has_callback: boolean; claimed_by_me: boolean; booking_intent: string | null; audio_quality_score: number | null;
};
type Policy = { timezone?: string; windows?: { days?: number[]; start?: string; end?: string }[] };
type VoiceData = { enabled: boolean; blackout: boolean; policy: Policy; sessions: Session[] };
const days = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const time = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
}).format(new Date(value)) + " UTC";

function BlackoutPolicy({ data }: { data: VoiceData }) {
  const rules = Array.isArray(data.policy.windows) ? data.policy.windows : [];
  return <SectionCard title="Channel and blackout">
    <div className="space-y-2 text-sm text-ink-2">
      <p><strong className="text-ink">Facility channel</strong> · {data.enabled ? "Enabled in facility settings" : "Disabled"}</p>
      <p><strong className="text-ink">Blackout</strong> · {data.blackout ? "Staffed callback routing applies" : "Outside configured blackout"}</p>
      {rules.length ? <ul className="space-y-1" aria-label="Configured blackout windows">
        {rules.map((rule, index) => {
          const hhmm = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
          if (rule === null || typeof rule !== "object" || !Array.isArray(rule.days) ||
            rule.days.some(day => !Number.isInteger(day) || !days[day]) ||
            !hhmm.test(rule.start ?? "") || !hhmm.test(rule.end ?? "")) {
            return <li key={index}>Invalid window. Review the facility configuration.</li>;
          }
          return <li key={index}>{rule.days.map(day => days[day]).join(", ")}
            {" · "}{rule.start}–{rule.end}{typeof data.policy.timezone === "string" && ` · ${data.policy.timezone}`}
          </li>;
        })}
      </ul> : <p>{data.blackout ? "Review the configured policy with your facility administrator." : "No blackout windows configured."}</p>}
    </div>
  </SectionCard>;
}

export default async function VoiceOperationsPage({ searchParams }: {
  searchParams: Promise<{ callback?: string; result?: string }>;
}) {
  const supabase = await createServerSupabase();
  const [facility, query] = await Promise.all([selectedFacility(supabase), searchParams]);
  const args = facility ? { p_facility_id: facility.id } : null;
  const [response, capabilities] = await Promise.all([
    args && supabase.rpc("api_list_voice_call_sessions", args),
    facility && readDashboardCapabilities(supabase, facility.id),
  ]);
  const data = response?.error ? null : response?.data as VoiceData | null;
  const selected = data?.sessions.find(session => session.id === query.callback && session.claimed_by_me &&
    session.handoff_status === "claimed" && session.has_callback);
  const callback = args && selected && voiceId.test(selected.id) ? await supabase.rpc("api_get_claimed_voice_callback", {
    ...args, p_session_id: selected.id,
  }) : null;
  const destination = !callback?.error && typeof callback?.data?.destination === "string" ? callback.data.destination : null;

  return <div className="space-y-5">
    <PageHeader backHref={base} backLabel="Back to communications" title="Voice sessions" subtitle={facility?.name} />
    {!data ? <Banner tone="warn">Select a facility where you have permission to manage communications.</Banner> : <>
      {query.result === "queued" && <Banner>Staffed callback queued.</Banner>}
      {query.result === "unavailable" && <Banner tone="warn">The callback could not be queued. Review the current session and try again.</Banner>}
      <nav aria-label="Voice operations" className="flex flex-wrap gap-2">
        <form action={refreshVoiceMonitor}><SubmitButton className={control}>Refresh sessions</SubmitButton></form>
        <Link href={base} className={control}>Open staffed handoff queue</Link>
        {capabilities?.schedule === true && <Link href="/schedule" className={control}>Open appointments</Link>}
      </nav>
      {!query.callback && <InboxRefresh intervalSeconds={30} />}
      <BlackoutPolicy data={data} />
      {query.callback && <SectionCard title="Claimed callback">
        {destination ? <>
          <p className="text-sm text-ink-2">Verify the caller’s identity before discussing appointment details.</p>
          <p className="mt-2"><a href={`tel:${destination}`} className="font-mono text-accent-ink underline">{destination}</a></p>
        </> : <Banner tone="warn">Claim the callback and sign in with two-factor authentication to see the number.</Banner>}
        <Link href={path} className="text-sm text-accent-ink underline">Hide callback details</Link>
      </SectionCard>}
      <SectionCard title="Recent sessions" description="Provider events and staffed handoffs for the selected facility.">
        {!data.sessions.length ? <p className="text-sm text-ink-2">No voice sessions have been recorded.</p> :
          <ul className="space-y-3">
            {data.sessions.map(session => <li key={session.id} className="space-y-3 rounded-[var(--radius-sm)] border border-line p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold text-ink">{labels[session.provider]} · {session.direction === "inbound" ? "Inbound" : "Outbound"}</h3>
                <span className="text-sm font-medium text-ink-2">{labels[session.status]}</span>
              </div>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <div><dt className="text-ink-2">Started</dt><dd className="tabular-nums text-ink">{time(session.started_at)}</dd></div>
                {session.ended_at && <div><dt className="text-ink-2">Ended</dt><dd className="tabular-nums text-ink">{time(session.ended_at)}</dd></div>}
                {session.audio_quality_score !== null && <div><dt className="text-ink-2">Audio confidence</dt>
                  <dd className="tabular-nums text-ink">{Math.round(session.audio_quality_score * 100)}%</dd></div>}
                {session.booking_intent && <div><dt className="text-ink-2">Booking intent</dt>
                  <dd className="text-ink">{labels[session.booking_intent]}</dd></div>}
                {session.handoff_reason && <div><dt className="text-ink-2">Handoff</dt>
                  <dd className="text-ink">{labels[session.handoff_reason]} · {session.handoff_status}</dd></div>}
              </dl>
              {session.handoff_id ? session.claimed_by_me && session.handoff_status === "claimed" && session.has_callback &&
                <Link className={control} prefetch={false} href={`${path}?callback=${session.id}`}>Show claimed callback number</Link> :
                <form action={routeVoiceCallback}>
                  <input type="hidden" name="session" value={session.id} />
                  <SubmitButton className={control} name="action" value="queue">Queue staffed callback</SubmitButton>
                </form>}
            </li>)}
          </ul>}
      </SectionCard>
    </>}
  </div>;
}
