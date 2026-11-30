import { Clock, Laptop, LogOut, ShieldCheck } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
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

const stamp = (value: string | null) =>
  value ? value.slice(0, 16).replace("T", " ") : "—";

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
  const sessions = (data ?? []) as Session[];
  const revoked = Number(sp.n ?? 0);
  const otherDevicesCount = sessions.filter((s) => !s.is_current).length;

  const kpis: StatItem[] = [
    {
      label: "Active sessions",
      value: sessions.length,
      detail: "Devices signed in to this account",
      tone: "accent",
    },
    {
      label: "Other devices",
      value: otherDevicesCount,
      detail: otherDevicesCount > 0 ? "Can be signed out remotely" : "Signed in here only",
      tone: otherDevicesCount > 0 ? "warn" : "default",
    },
    {
      label: "Token window",
      value: "≤ 1 hr",
      detail: "Max lifetime of issued access tokens",
      tone: "default",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Account Security"
        title="Sessions"
        subtitle="Every device signed in to your account. Signing one out removes it here; the token it already holds is a separate thing, and it is not revoked by this screen."
        backHref="/"
        backLabel="Back to the overview"
        actions={
          <form action={revokeOtherSessions}>
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out every other device</span>
            </SubmitButton>
          </form>
        }
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}

        {sp.ok === "one" &&
          (revoked > 0 ? (
            <Banner>
              Signed out on that device. {TOKEN_WINDOW}
            </Banner>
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

      <StatGrid items={kpis} />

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
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Sessions signed in to your account</caption>
              <thead>
                <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Device
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    IP
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Signed in
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Last refreshed
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Expires
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.map((s) => (
                  <tr
                    key={s.session_id}
                    className="align-top transition-colors hover:bg-hover/60"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-start gap-2">
                        <Laptop
                          className="mt-0.5 h-4 w-4 shrink-0 text-ink-3"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <span
                            className="block max-w-[16rem] truncate font-medium text-ink sm:max-w-[24rem]"
                            title={s.user_agent ?? undefined}
                          >
                            {s.user_agent ?? "Unknown device"}
                          </span>
                          {s.is_current && (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-accent-ink">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>This device</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-2">
                      {s.ip ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3">
                      {stamp(s.created_at)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3">
                      {stamp(s.refreshed_at)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3">
                      {stamp(s.not_after)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {/* No control on the current row: revoking it deletes the session this request is
                          running under, and the redirect that follows lands back here signed out. */}
                      {!s.is_current && (
                        <form action={revokeSession}>
                          <input type="hidden" name="sessionId" value={s.session_id} />
                          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover">
                            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sign out</span>
                          </SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-line bg-sunken/50 px-4 py-3 text-xs text-ink-3">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
        <p className="max-w-prose leading-relaxed">{TOKEN_WINDOW}</p>
      </div>
    </div>
  );
}
