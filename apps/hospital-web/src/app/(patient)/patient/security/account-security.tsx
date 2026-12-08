import { deviceName } from "@/lib/device-name";
import { AccountContacts } from "./contacts";
import { readAccountAccess, type AccountSurface } from "@/lib/auth/account-access";
import { AuthenticatorSetup } from "@/components/patient/authenticator-setup";
import { Clock, KeyRound, Laptop, LogOut, ShieldCheck } from "lucide-react";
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
  changeAccountPassword,
  revokeOtherAccountSessions,
  revokeAccountSession,
} from "./actions";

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

export async function AccountSecurity({
  searchParams, surface,
}: {
  surface: AccountSurface;
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const access = await readAccountAccess(supabase);
  if (surface === "staff" && access === "staff_setup") {
    const { data, error } = await supabase.auth.mfa.listFactors();
    return <div className="space-y-6">
      <PageHeader title="My profile" subtitle="Verify an authenticator to manage your sign-in details." />
      <SectionCard title="Two-factor authentication" titleId="staff-initial-authenticator">
        {error || data?.totp?.some(factor => factor.status === "verified") ? <Banner tone="warn">Sign in with your existing authenticator to continue.</Banner> : <AuthenticatorSetup />}
      </SectionCard>
    </div>;
  }
  if (access !== "staff" && !(surface === "patient" && access === "patient")) {
    return <Banner tone="warn">Account security settings are unavailable. Staff need an active facility membership and a verified authenticator session.</Banner>;
  }
  const { data: { user } } = surface === "staff" ? await supabase.auth.getUser() : { data: { user: null } };

  const [sessionsRes, factorsRes, aalRes] = await Promise.all([
    supabase.rpc("api_list_my_sessions"),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  const sessions = (sessionsRes.data ?? []) as SessionRow[];
  sessions.sort((a, b) => Number(b.is_current) - Number(a.is_current));
  const otherDevicesCount = sessions.filter((s) => !s.is_current).length;
  const revokedCount = Number(sp.n ?? 0);

  const totpFactors = (factorsRes.data?.totp ?? []).filter(
    (f) => f.status === "verified",
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title={surface === "staff" ? "My profile" : "Account security"}
        subtitle={surface === "staff" ? "Manage your sign-in details and the devices that can access your workstation." : "Manage your sign-in email, account phone, password, authenticator and devices."}

      />

      <div>
        {sp.err && !sp.err.startsWith("contact_") && <Banner tone="warn">{securityErrorMessage(sp.err)}</Banner>}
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

      {surface === "staff" && <SectionCard title="Staff account" titleId="staff-account">
        <p className="break-words text-sm font-semibold">{user?.user_metadata?.display_name || "Staff member"}</p>
        <p className="mt-1 break-words text-sm text-ink-2">{user?.email}</p>
        <p className="mt-3 text-sm text-ink-3">Your facility records confirmed security changes without storing contact details or credentials in its report.</p>
      </SectionCard>}
      <AccountContacts status={sp.ok ?? sp.err} surface={surface} />

      {/* Password & 2FA/TOTP Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <MotionEnter>
          <SectionCard
            title="Change password"
            titleId="change-password-heading"
            description="Requires your current password before setting a new passphrase (minimum 10 characters)."
          >
            <form action={changeAccountPassword.bind(null, surface)} className="space-y-4">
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
            title="Two-factor authentication"
            titleId="mfa-status-heading"
            description="Add an authenticator code to your account sign-in."
          >
            {factorsRes.error ? (
              <Banner tone="warn">
                Authenticator status could not be loaded. Refresh to try again.
              </Banner>
            ) : totpFactors.length ? (
              <div className="space-y-3">
                <p className="font-semibold text-success">
                  Authenticator enabled
                </p>
                <ul className="space-y-2 text-sm">
                  {totpFactors.map((factor) => (
                    <li key={factor.id}>
                      {factor.friendly_name || "Authenticator app"} · Verified
                    </li>
                  ))}
                </ul>
                {surface === "staff" && <details>
                  <summary className="cursor-pointer text-sm font-semibold text-accent-ink">Add another authenticator</summary>
                  <div className="pt-3"><AuthenticatorSetup additional /></div>
                </details>}
                {!aalRes.error && aalRes.data?.currentLevel === "aal2" && (
                  <p className="text-sm text-ink-2">
                    You verified this session with a second factor.
                  </p>
                )}
              </div>
            ) : (
              <AuthenticatorSetup />
            )}
          </SectionCard>
        </MotionEnter>
      </div>

      {/* Active Sessions Table */}
      <MotionEnter delayMs={120}>
        <SectionCard
          title="Active sessions"
          titleId="patient-sessions-heading"
          description={
            sessionsRes.error
              ? undefined
              : `${sessions.length} signed-in ${
                  sessions.length === 1 ? "device" : "devices"
                }. Revoking a device ends its refresh session immediately.`
          }
          noPadding
        >
          {sessionsRes.error ? null : sessions.length === 0 ? (
            <EmptyState
              icon={<Laptop className="h-5 w-5" aria-hidden="true" />}
              title="No active sessions listed"
              description="Active browser and mobile sessions will appear here."
            />
          ) : (
            <div className="divide-y divide-line">
              {sessions.map((s) => (
                <article key={s.session_id} className="space-y-2 px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {s.is_current && (
                        <ShieldCheck
                          className="h-4 w-4 text-success"
                          aria-hidden="true"
                        />
                      )}
                      {s.is_current ? "This device" : "Other device"}
                    </h3>
                    <span className="text-xs text-ink-3">
                      Last active {formatTimestamp(s.refreshed_at ?? s.created_at)}
                    </span>
                  </div>
                  <p className="break-words text-sm text-ink-2">
                    {deviceName(s.user_agent)}
                  </p>
                  <p className="text-xs text-ink-3">
                    Signed in {formatTimestamp(s.created_at)} · IP{" "}
                    {s.ip || "unavailable"}
                  </p>
                  {!s.is_current && (
                    <form action={revokeAccountSession.bind(null, surface)}>
                      <input
                        type="hidden"
                        name="sessionId"
                        value={s.session_id}
                      />
                      <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm">
                        Sign out this device
                      </SubmitButton>
                    </form>
                  )}
                </article>
              ))}
              {otherDevicesCount > 0 && (
                <details className="px-5 py-4">
                  <summary className="cursor-pointer text-sm font-semibold text-danger">
                    Sign out all other devices
                  </summary>
                  <p className="my-2 text-sm text-ink-2">
                    You will stay signed in here. The other{" "}
                    {otherDevicesCount === 1
                      ? "device"
                      : otherDevicesCount + " devices"}{" "}
                    will need to sign in again.
                  </p>
                  <form action={revokeOtherAccountSessions.bind(null, surface)}>
                    <SubmitButton className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3 py-2 text-sm text-danger">
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Confirm sign-out
                    </SubmitButton>
                  </form>
                </details>
              )}
            </div>
          )}
        </SectionCard>
      </MotionEnter>

      <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-line bg-sunken/50 px-4 py-3 text-xs text-ink-3">
        <Clock
          className="mt-0.5 h-4 w-4 shrink-0 text-ink-3"
          aria-hidden="true"
        />
        <p className="max-w-prose leading-relaxed">{TOKEN_WINDOW}</p>
      </div>
    </div>
  );
}
