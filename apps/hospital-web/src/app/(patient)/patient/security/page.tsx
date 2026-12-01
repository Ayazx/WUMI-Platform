import Link from "next/link";
import {
  Clock,
  KeyRound,
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { formatTimestamp } from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  changePatientPassword,
  revokeOtherPatientSessions,
  revokePatientSession,
} from "./actions";

export const instant = false;

type SessionRow = {
  session_id: string;
  created_at: string | null;
  refreshed_at: string | null;
  not_after: string | null;
  user_agent: string | null;
  ip: string | null;
  is_current: boolean;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none";

const TOKEN_WINDOW =
  "Access tokens already issued to another browser remain valid until they expire (at most one hour).";

function securityErrorMessage(code: string): string {
  if (code === "password_too_short") {
    return "New password must be at least 10 characters long. (password_too_short)";
  }
  if (code === "password_mismatch") {
    return "New password and confirmation do not match. (password_mismatch)";
  }
  return refusal(code);
}

export default async function PatientSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const [sessionsRes, factorsRes, aalRes] = await Promise.all([
    supabase.rpc("api_list_my_sessions"),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  const sessions = (sessionsRes.data ?? []) as SessionRow[];
  const otherDevicesCount = sessions.filter((s) => !s.is_current).length;
  const revokedCount = Number(sp.n ?? 0);

  const totpFactors = (factorsRes.data?.totp ?? []).filter(
    (f) => f.status === "verified",
  );
  const currentAal = aalRes.data?.currentLevel ?? "aal1";

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Account Security"
        title="Security & Sessions"
        subtitle="Inspect signed-in devices, rotate your password, and review two-factor authenticator status for your Wumi Health account."
        actions={
          <form action={revokeOtherPatientSessions}>
            <SubmitButton
              disabled={otherDevicesCount === 0}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out every other device</span>
            </SubmitButton>
          </form>
        }
      />

      <div>
        {sp.err && <Banner tone="warn">{securityErrorMessage(sp.err)}</Banner>}
        {sessionsRes.error && (
          <Banner tone="warn">{refusal(sessionsRes.error.message)}</Banner>
        )}
        {sp.ok === "password" && (
          <Banner>Your account password has been updated.</Banner>
        )}
        {sp.ok === "one" &&
          (revokedCount > 0 ? (
            <Banner>Signed out that device. {TOKEN_WINDOW}</Banner>
          ) : (
            <Banner tone="warn">That session was already signed out.</Banner>
          ))}
        {sp.ok === "others" &&
          (revokedCount > 0 ? (
            <Banner>
              Signed out {revokedCount} other{" "}
              {revokedCount === 1 ? "device" : "devices"}. {TOKEN_WINDOW}
            </Banner>
          ) : (
            <Banner tone="warn">
              No other active devices were found on your account.
            </Banner>
          ))}
      </div>

      {/* Password & 2FA/TOTP Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <MotionEnter>
          <SectionCard
            title="Change password"
            titleId="change-password-heading"
            description="Requires your current password before setting a new passphrase (minimum 10 characters)."
          >
            <form action={changePatientPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="currentPassword"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Current password
                </label>
                <PasswordInput
                  id="currentPassword"
                  name="currentPassword"
                  required
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  New password
                </label>
                <PasswordInput
                  id="newPassword"
                  name="newPassword"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  placeholder="At least 10 characters"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Confirm new password
                </label>
                <PasswordInput
                  id="confirmPassword"
                  name="confirmPassword"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end border-t border-line pt-4">
                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Update password</span>
                </SubmitButton>
              </div>
            </form>
          </SectionCard>
        </MotionEnter>

        <MotionEnter delayMs={60}>
          <SectionCard
            title="Two-factor authentication (TOTP)"
            titleId="mfa-status-heading"
            description="Optional authenticator app protection for your personal health vault."
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone
                    className={`h-4 w-4 ${
                      totpFactors.length > 0 ? "text-success" : "text-ink-3"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {totpFactors.length > 0
                        ? "Authenticator enrolled"
                        : "Password-only sign-in"}
                    </p>
                    <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-3">
                      Session assurance: {currentAal}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                    totpFactors.length > 0
                      ? "border-success/35 bg-success-surface text-success"
                      : "border-line-strong bg-raised text-ink-3"
                  }`}
                >
                  {totpFactors.length > 0 ? "Active" : "Optional"}
                </span>
              </div>

              {totpFactors.length > 0 ? (
                <ul className="space-y-2 text-xs text-ink-2">
                  {totpFactors.map((factor) => (
                    <li
                      key={factor.id}
                      className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/30 px-3 py-2"
                    >
                      <span className="font-medium text-ink">
                        {factor.friendly_name || "Authenticator app (TOTP)"}
                      </span>
                      <span className="font-mono text-[11px] text-success">
                        Verified
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="space-y-2.5 text-xs leading-relaxed text-ink-2">
                  <p>
                    Patient accounts can sign in smoothly with password verification,
                    while sensitive actions like changing your{" "}
                    <Link
                      href="/patient/consents"
                      className="font-medium text-accent-ink hover:underline"
                    >
                      Record Sharing Posture
                    </Link>{" "}
                    always enforce server-side password step-up.
                  </p>
                  <p className="text-ink-3">
                    Want extra protection? You can enroll a TOTP authenticator app
                    (Google Authenticator, 1Password, or Apple Passwords) during{" "}
                    <Link
                      href="/login/mfa"
                      className="font-medium text-accent-ink hover:underline"
                    >
                      MFA verification
                    </Link>{" "}
                    once enabled on your account.
                  </p>
                </div>
              )}
            </div>
          </SectionCard>
        </MotionEnter>
      </div>

      {/* Active Sessions Table */}
      <MotionEnter delayMs={120}>
        <SectionCard
          title="Active sessions"
          titleId="patient-sessions-heading"
          description={`${sessions.length} signed-in ${
            sessions.length === 1 ? "device" : "devices"
          }. Revoking a device ends its refresh session immediately.`}
          noPadding
        >
          {sessions.length === 0 ? (
            <EmptyState
              icon={<Laptop className="h-5 w-5" aria-hidden="true" />}
              title="No active sessions listed"
              description="Active browser and mobile sessions will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Active sessions on your Wumi Health account
                </caption>
                <thead>
                  <tr className="border-b border-line bg-band/30 font-mono text-[11px] uppercase tracking-wider text-ink-3">
                    <th scope="col" className="px-5 py-3 font-medium">
                      Device
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      IP Address
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Signed In
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Last Active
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
                      className="align-top transition-colors hover:bg-hover/50"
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
                              {s.user_agent ?? "Unknown browser"}
                            </span>
                            {s.is_current && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-accent-ink">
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
                        {formatTimestamp(s.created_at)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3">
                        {formatTimestamp(s.refreshed_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {!s.is_current && (
                          <form action={revokePatientSession}>
                            <input
                              type="hidden"
                              name="sessionId"
                              value={s.session_id}
                            />
                            <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover hover:text-ink">
                              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Revoke</span>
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
      </MotionEnter>

      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-line bg-sunken/50 px-4 py-3 text-xs text-ink-3">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
        <p className="max-w-prose leading-relaxed">{TOKEN_WINDOW}</p>
      </div>
    </div>
  );
}
