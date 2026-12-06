"use server";

import { redirect } from "next/navigation";
import { refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";

export type JoinState = { error: string | null; needsVerification?: boolean };

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.wumihealth.com").replace(/\/+$/, "");

/**
 * Creates a pending practitioner account. Dentists are `doctor` too (contract §3.3): there is
 * no dentist coarse role, and the practice type travels with the credential submission.
 */
export async function joinAsPractitioner(_prev: JoinState, formData: FormData): Promise<JoinState> {
  const practiceType = String(formData.get("practiceType") ?? "");
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (practiceType !== "medical" && practiceType !== "dental") return { error: "Choose doctor or dentist." };
  if (fullName.length < 3) return { error: "Enter your full name as it appears on your PMDC certificate." };
  if (!email.includes("@")) return { error: "Enter a valid email address." };
  if (password.length < 12) return { error: "Password must be at least 12 characters long." };
  if (formData.get("consent") !== "on") return { error: "Confirm that you will send your own PMDC registration." };

  const supabase = await createAuthSupabase();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: fullName,
        full_name: fullName,
        requested_role: "doctor",
        role_request_reason: `solo_practice:${practiceType}`,
      },
      emailRedirectTo: `${APP_URL}/login?ok=registered&next=/practice/setup`,
    },
  });
  if (error) return { error: refusal(error.message) };
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: "This email already has a Wumi account. A practitioner application needs a new account; sign in only if you created it from this page." };
  }
  if (data.session) redirect(`/practice/setup?type=${practiceType}`);
  return { error: null, needsVerification: true };
}
