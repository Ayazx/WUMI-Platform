"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export type VaultActionResult = { ok: boolean; message: string };

const errors: Record<string, string> = {
  invalid_pin: "Enter a six-digit PIN.",
  pin_mismatch: "The new PIN and confirmation must match.",
  pin_too_simple: "Choose a PIN that is not one digit repeated or a straight run such as 123456.",
  wrong_pin: "The vault PIN was not accepted.",
  pin_locked:
    "PIN verification is temporarily locked. Try again after the cooldown.",
  pin_not_set: "Set your vault PIN first.",
  pin_change_requires_proof:
    "The current PIN or account password was not accepted.",
  no_patient_record:
    "A linked patient record is required to manage your vault.",
  not_authenticated: "Sign in again to manage your vault.",
  rate_limited: "Too many attempts. Wait before trying again.",
  rate_limit_exceeded: "Too many attempts. Wait before trying again.",
  vault_unavailable:
    "The vault service could not complete the request. Refresh and check its status.",
};

function failure(code: string): VaultActionResult {
  const known = Object.hasOwn(errors, code) ? code : "vault_unavailable";
  return { ok: false, message: errors[known] + " (" + known + ")" };
}

export async function managePatientVault(
  _previous: VaultActionResult | null,
  form: FormData,
): Promise<VaultActionResult> {
  const mode = form.get("intent");
  const pin = String(form.get("pin") ?? "");
  if (mode !== "lock" && !/^\d{6}$/.test(pin)) return failure("invalid_pin");
  const changing = mode === "create" || mode === "change" || mode === "recover";
  if (changing && pin !== form.get("confirmPin"))
    return failure("pin_mismatch");
  if (!changing && mode !== "unlock" && mode !== "lock")
    return failure("vault_unavailable");

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return failure("not_authenticated");
    const owner = await supabase
      .from("patients")
      .select("id")
      .eq("user_id", user.id)
      .is("merged_into", null)
      .limit(1)
      .maybeSingle();
    if (owner.error) return failure("vault_unavailable");
    if (!owner.data?.id) return failure("no_patient_record");

    if (mode === "lock") {
      const { error } = await supabase.rpc("api_vault_lock");
      if (error) return failure(error.message);
    } else if (mode === "unlock") {
      // Verify uses the backend's persistent attempt counter. Unlock independently requires the PIN.
      const checked = await supabase.rpc("api_verify_vault_pin", {
        p_pin: pin,
      });
      if (checked.error) return failure(checked.error.message);
      if (checked.data !== true)
        return failure(
          checked.data === false ? "wrong_pin" : "vault_unavailable",
        );
      const result = await supabase.rpc("api_vault_unlock", {
        p_pin: pin,
        p_method: "pin",
      });
      if (result.error) return failure(result.error.message);
      if (!result.data?.expires_at || !result.data?.grant_id)
        return failure("vault_unavailable");
    } else {
      const currentPin =
        mode === "change" ? String(form.get("currentPin") ?? "") : null;
      const password =
        mode === "recover" ? String(form.get("password") ?? "") : null;
      if (
        (mode === "change" && !/^\d{6}$/.test(currentPin ?? "")) ||
        (mode === "recover" && !password)
      ) {
        return failure("pin_change_requires_proof");
      }
      const result = await supabase.rpc("api_set_vault_pin", {
        p_pin: pin,
        p_current_pin: currentPin,
        p_account_password: password,
      });
      if (result.error) return failure(result.error.message);
    }
  } catch {
    return failure("vault_unavailable");
  }
  revalidatePath("/patient", "layout");
  return {
    ok: true,
    message:
      mode === "lock"
        ? "Your vault is locked."
        : mode === "unlock"
          ? "Your vault was unlocked for five minutes."
          : "Your vault PIN was saved.",
  };
}

/** Puts one of the patient's own visits into, or takes it out of, the privacy vault (Matrix D140). */
export async function setVisitProtection(form: FormData): Promise<void> {
  const visitId = String(form.get("visitId") ?? "");
  const protect = form.get("protect") === "1";
  let code: string | null = null;
  if (!/^[0-9a-f-]{36}$/i.test(visitId)) {
    code = "invalid_argument";
  } else {
    const supabase = await createServerSupabase();
    const { error } = await supabase.rpc(protect ? "api_add_to_vault" : "api_remove_from_vault", {
      p_resource_type: "encounter",
      p_resource_id: visitId,
    });
    code = error?.message ?? null;
  }
  revalidatePath("/patient", "layout");
  redirect(
    code
      ? `/patient/consents?err=${encodeURIComponent(code)}#vault-heading`
      : `/patient/consents?ok=${protect ? "vaulted" : "unvaulted"}#vault-heading`,
  );
}
