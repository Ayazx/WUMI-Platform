import type { SupabaseClient } from "@supabase/supabase-js";
import type { PracticeType } from "@/lib/practitioner-onboarding";

/** Shape of public.api_get_my_practitioner_onboarding() (migration …000263). */
export type Onboarding = {
  status: string;
  eligible?: boolean;
  practice_type?: PracticeType | null;
  request_id?: string;
  missing?: string[];
  submitted_at?: string | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  expires_at?: string | null;
  specialty_codes?: string[] | null;
  practice?: { org_group_id: string; facility_id: string; practitioner_id: string } | null;
  setup_checklist: { key: string; done: boolean }[];
  profile_publish_status?: string | null;
  profile_version?: number | null;
};

export async function readOnboarding(supabase: SupabaseClient): Promise<{ data: Onboarding | null; error: string | null }> {
  const { data, error } = await supabase.rpc("api_get_my_practitioner_onboarding");
  if (error) return { data: null, error: error.message };
  if (!data || typeof data !== "object" || typeof (data as Onboarding).status !== "string") {
    return { data: null, error: "request_failed" };
  }
  const onboarding = data as Onboarding;
  return { data: { ...onboarding, setup_checklist: Array.isArray(onboarding.setup_checklist) ? onboarding.setup_checklist : [] }, error: null };
}

export type Specialty = { code: string; display: string };

export async function readBookableSpecialties(supabase: SupabaseClient): Promise<Specialty[]> {
  const { data } = await supabase.rpc("api_list_specialties", { p_bookable_only: true });
  return Array.isArray(data) ? (data as Specialty[]).filter((s) => typeof s?.code === "string") : [];
}

export const VERIFIED_STATES = new Set(["approved", "suspended", "expired"]);
export const WAITING_STATES = new Set(["submitted", "in_review"]);

/** Shape of public.api_get_my_practitioner_draft() (migration …000319). */
export type PractitionerDraft = {
  status: "needs_info" | "rejected";
  practice_type: PracticeType;
  pmdc_registration_no: string;
  registration_category: string;
  name_on_register: string;
  father_name_on_register: string | null;
  specialty_claims: { code: string; qualification?: { degree?: string; institution?: string; year?: number }; certificate_document_id: string }[];
  documents: { id: string; kind: string; uploaded_at: string }[];
};

export async function readPractitionerDraft(supabase: SupabaseClient): Promise<PractitionerDraft | null> {
  const { data, error } = await supabase.rpc("api_get_my_practitioner_draft");
  return error || !data || typeof data !== "object" ? null : (data as PractitionerDraft);
}
