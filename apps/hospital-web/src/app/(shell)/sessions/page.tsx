import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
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

  return (
    <div>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold">Sessions</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          Every device signed in to your account. Signing one out removes it here; the token it
          already holds is a separate thing, and it is not revoked by this screen.
        </p>
      </header>

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}

      {sp.ok === "one" &&
        (revoked > 0 ? (
          <Banner>
            Signed out on that device. {TOKEN_WINDOW}
          </Banner>
        ) : (
          <Banner tone="warn">
            Nothing was found to sign out — that session is already gone. The list below is what is
            left.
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form action={revokeOtherSessions}>
          <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger/20">
            Sign out every other device
          </SubmitButton>
        </form>
        <p className="text-xs text-ink-4">This device stays signed in.</p>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Sessions signed in to your account</caption>
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Device", "IP", "Signed in", "Last refreshed", "Expires", ""].map((h, i) => (
                <th key={i} className="px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.session_id} className="border-t border-line align-top">
                <td className="px-3 py-2">
                  <span
                    className="block max-w-[24rem] truncate text-ink-2"
                    title={s.user_agent ?? undefined}
                  >
                    {s.user_agent ?? "Unknown device"}
                  </span>
                  {s.is_current && (
                    <span className="mt-1 inline-block rounded border border-accent/40 bg-accent-surface px-1.5 py-0.5 text-[10px] uppercase text-accent-ink">
                      This device
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">{s.ip ?? "—"}</td>
                <td className="px-3 py-2 tabular-nums text-ink-3">{stamp(s.created_at)}</td>
                <td className="px-3 py-2 tabular-nums text-ink-3">{stamp(s.refreshed_at)}</td>
                <td className="px-3 py-2 tabular-nums text-ink-3">{stamp(s.not_after)}</td>
                <td className="px-3 py-2">
                  {/* No control on the current row: revoking it deletes the session this request is
                      running under, and the redirect that follows lands back here signed out. */}
                  {!s.is_current && (
                    <form action={revokeSession}>
                      <input type="hidden" name="sessionId" value={s.session_id} />
                      <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-raised">
                        Sign out
                      </SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {sessions.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={6} className="px-3 py-6 text-sm text-ink-4">
                  No sessions are listed for this account.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 max-w-prose text-xs text-ink-4">{TOKEN_WINDOW}</p>

      <Link href="/" className="mt-6 inline-block text-sm text-accent-ink underline">
        Back to the overview
      </Link>
    </div>
  );
}
