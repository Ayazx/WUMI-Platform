import type { AccountSurface } from "@/lib/auth/account-access";
import { Banner } from "@/components/ui/banner";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { verifiedPhoneChangesEnabled } from "@/lib/auth/phone-settings";
import { createServerSupabase } from "@/lib/supabase/server";
import { requestContactChange, confirmAccountPhone } from "./contact-actions";

const label = "block text-xs font-medium text-ink-2";
const button = "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover";
const input = "mt-1.5 block w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-ink";
const messages: Record<string, string> = {
  contact_denied: "Account changes require an active account and the applicable security verification.",
  contact_invalid: "Enter a valid destination and your current password.",
  contact_password: "Check your current password before requesting a change.",
  contact_same: "This destination is already on your account.",
  contact_request: "The change could not be requested. Check the details and try again.",
  contact_limit: "Too many requests. Wait before requesting another confirmation.",
  contact_sms_off: "SMS verification is unavailable.",
  contact_code: "The verification code is invalid or has expired. Check the latest message.",
  contact_email_sent: "Check the confirmation instructions at your current and new inboxes. Return here to check your sign-in email.",
  contact_phone_sent: "Enter the code sent to the new number.",
  contact_phone_done: "Your account phone has been verified.",
};
export async function AccountContacts({ status, surface }: { status?: string; surface: AccountSurface }) {
  const client = await createServerSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const sms = await verifiedPhoneChangesEnabled();
  return <div id="account-contacts" className="space-y-4">
    {status && messages[status] && <Banner>{messages[status]}</Banner>}
    <div className="grid gap-6 lg:grid-cols-2">
      {(["email", "phone"] as const).map(kind => <SectionCard key={kind}
        title={kind === "email" ? "Sign-in email" : "Account phone"} titleId={`account-${kind}`}>
        <p className="mb-3 break-words text-sm">{user[kind] || "No verified destination"}</p>
        {kind === "email" && user.new_email && <p className="mb-3 text-sm">Awaiting confirmation for {user.new_email}.</p>}
        {kind === "phone" && surface === "patient" && <p className="mb-3 text-sm">Your clinic contact, emergency contact and reminder permissions are managed separately.</p>}
        {kind === "phone" && !sms ? <p className="text-sm text-ink-3">Phone changes require SMS verification, which is unavailable here.</p> :
          <form action={requestContactChange.bind(null, surface)} className="space-y-3">
            <input type="hidden" name="kind" value={kind}/>
            <label className={label}>New {kind === "email" ? "email address" : "phone with country code"}
              <input className={input} type={kind === "email" ? "email" : "tel"} autoComplete="off" name="destination" required/>
            </label>
            <label className={label}>Current password<input className={input} type="password" name="password" autoComplete="current-password" required/></label>
            <SubmitButton className={button}>Request {kind} change</SubmitButton>
          </form>}
        {kind === "phone" && sms && user.new_phone && <form action={confirmAccountPhone.bind(null, surface)} className="mt-4 space-y-3">
          <label className={label}>Verification code<input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" required/></label>
          <SubmitButton className={button}>Verify account phone</SubmitButton>
        </form>}
      </SectionCard>)}
    </div>
  </div>;
}
