"use server";

import { accountSecurityPath, allowAccountChanges, type AccountSurface } from "@/lib/auth/account-access";
import { redirect } from "next/navigation";
import { verifiedPhoneChangesEnabled } from "@/lib/auth/phone-settings";
import { createServerSupabase } from "@/lib/supabase/server";

function finish(surface: AccountSurface, key: "ok" | "err", value: string): never {
  redirect(`${accountSecurityPath(surface)}?${key}=contact_${value}#account-contacts`);
}

export async function requestContactChange(surface: AccountSurface, form: FormData) {
  const kind = form.get("kind");
  const value = String(form.get("destination") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (kind !== "phone" && kind !== "email") finish(surface, "err", "invalid");
  if (kind === "phone" && !(await verifiedPhoneChangesEnabled())) finish(surface, "err", "sms_off");
  const valid = kind === "phone" ? /^\+[1-9]\d{7,14}$/.test(value) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
  if (!valid || !password) finish(surface, "err", "invalid");
  const client = await createServerSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");
  if (!(await allowAccountChanges(client, surface))) finish(surface, "err", "denied");
  const check = await client.rpc("api_verify_password", { p_password: password });
  if (check.error || check.data !== true) finish(surface, "err", "password");
  if ((kind === "email" && user.email?.toLowerCase() === value.toLowerCase()) ||
      (kind === "phone" && user.phone?.replace(/^\+/, "") === value.slice(1))) finish(surface, "err", "same");
  const { error } = await client.auth.updateUser(kind === "email" ? { email: value } : { phone: value });
  if (error) finish(surface, "err", error.status === 429 ? "limit" : "request");
  finish(surface, "ok", kind === "email" ? "email_sent" : "phone_sent");
}

export async function confirmAccountPhone(surface: AccountSurface, form: FormData) {
  if (!(await verifiedPhoneChangesEnabled())) finish(surface, "err", "sms_off");
  const client = await createServerSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");
  if (!(await allowAccountChanges(client, surface))) finish(surface, "err", "denied");
  const token = String(form.get("code") ?? "").trim();
  if (!user.new_phone || !/^\d{6,8}$/.test(token)) finish(surface, "err", "code");
  const { error } = await client.auth.verifyOtp({ phone: user.new_phone, token, type: "phone_change" });
  if (error) finish(surface, "err", "code");
  finish(surface, "ok", "phone_done");
}
