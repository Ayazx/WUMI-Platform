import { Clock, Laptop, LogOut } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { revokeOtherSessions, revokeSession } from "./actions";

export const instant = false;

type Session = {
  session_id: string;
  created_at: string | null;
  refreshed_at: string | null;
  not_after: string | null;
  user_agent: string | null;
  ip: string | null;
  is_current: boolean;
};

function stamp(value: string | null) {
  if (!value) return "Unavailable";
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "Unavailable";
  return (
    new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(time) + " UTC"
  );
}

function deviceName(agent: string | null) {
  if (!agent) return "Unidentified device";
  const browser = /Edg/i.test(agent)
    ? "Edge"
    : /Firefox/i.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/i.test(agent)
        ? "Chrome"
        : /Safari/i.test(agent)
          ? "Safari"
          : "Browser";
  const platform = /iPhone|iPad/i.test(agent)
    ? "iOS"
    : /Android/i.test(agent)
      ? "Android"
      : /Windows/i.test(agent)
        ? "Windows"
        : /Macintosh/i.test(agent)
          ? "macOS"
          : /Linux/i.test(agent)
            ? "Linux"
            : "";
  return platform ? `${browser} on ${platform}` : browser;
}

/**
 * The database deletes the session row; it cannot reach into a token that was already handed out.
 * Every sentence on this page says so, because "signed out" reads as "that laptop is locked out now"
 * and it is not — for up to an hour it still holds a working token.
 */
const TOKEN_WINDOW =
  "Access tokens already issued keep working until they expire — at most an hour.";

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const { data, error } = await supabase.rpc("api_list_my_sessions");
  const sessions = [...((data ?? []) as Session[])].sort(
    (a, b) => Number(b.is_current) - Number(a.is_current),
  );
  const revoked = Number(sp.n ?? 0);
  const otherDevicesCount = sessions.filter((s) => !s.is_current).length;

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Account Security"
        title="Signed-in devices"
        subtitle="Review where you are signed in and end sessions on devices you no longer use."
        backHref="/"
        backLabel="Back to the overview"
        actions={
          !error &&
          otherDevicesCount > 0 && (
            <form action={revokeOtherSessions}>
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out every other device</span>
              </SubmitButton>
            </form>
          )
        }
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}

        {sp.ok === "one" &&
          (revoked > 0 ? (
            <Banner>Signed out on that device. {TOKEN_WINDOW}</Banner>
          ) : (
            <Banner tone="warn">
              Nothing was found to sign out — that session is already gone. The list below is what
              is left.
            </Banner>
          ))}

        {sp.ok === "others" &&
          (revoked > 0 ? (
            <Banner>
              Signed out on {revoked} other {revoked === 1 ? "device" : "devices"}. {TOKEN_WINDOW}
            </Banner>
          ) : (
            <Banner tone="warn">
              Nothing was found to sign out — there are no other devices on this account. You are
              signed in here only.
            </Banner>
          ))}

        {error && <Banner tone="warn">{refusal(error.message)}</Banner>}
      </div>

      {!error && (
        <SectionCard
          title="Active devices"
          titleId="active-sessions-heading"
          description="This device stays signed in when you revoke other sessions."
          noPadding
        >
          {sessions.length === 0 ? (
            <EmptyState
              icon={<Laptop className="h-5 w-5" aria-hidden="true" />}
              title="No active sessions listed"
              description="No sessions are listed for this account."
            />
          ) : (
            <ul className="divide-y divide-line">
              {sessions.map((device) => (
                <li
                  key={device.session_id}
                  className="flex flex-wrap items-start justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <Laptop className="h-4 w-4 text-ink-3" aria-hidden="true" />
                      {deviceName(device.user_agent)}
                      {device.is_current && (
                        <span className="rounded bg-accent-surface px-2 py-0.5 text-xs text-accent-ink">
                          This device
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-sm text-ink-2">
                      Last active {stamp(device.refreshed_at ?? device.created_at)}
                    </p>
                    <details className="mt-2 text-xs text-ink-3">
                      <summary className="cursor-pointer font-medium">Device details</summary>
                      <dl className="mt-2 space-y-1">
                        <div>
                          <dt>Signed in</dt>
                          <dd>{stamp(device.created_at)}</dd>
                        </div>
                        <div>
                          <dt>Session expires</dt>
                          <dd>{stamp(device.not_after)}</dd>
                        </div>
                        <div>
                          <dt>IP address</dt>
                          <dd>{device.ip || "Unavailable"}</dd>
                        </div>
                        <div>
                          <dt>Browser information</dt>
                          <dd className="break-words">{device.user_agent || "Unavailable"}</dd>
                        </div>
                      </dl>
                    </details>
                  </div>
                  {!device.is_current && (
                    <form action={revokeSession}>
                      <input type="hidden" name="sessionId" value={device.session_id} />
                      <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm">
                        Sign out this device
                      </SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-line bg-sunken/50 px-4 py-3 text-xs text-ink-3">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
        <p className="max-w-prose leading-relaxed">{TOKEN_WINDOW}</p>
      </div>
    </div>
  );
}
