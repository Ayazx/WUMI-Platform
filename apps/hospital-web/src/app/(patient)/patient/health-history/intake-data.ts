import type { SupabaseClient } from "@supabase/supabase-js";
import { refusal } from "@/lib/errors";
import { SECTION_KEYS, type IntakeSection } from "./labels";

export type LockedItem = { table: string; row_id: string; summary: string; verification_status: string; protected: boolean };

export type SectionState = {
  key: string;
  status: string;
  version: number;
  updated_at: string | null;
  payload: { answers?: Record<string, unknown>; items?: Record<string, unknown>[] };
  locked_items: LockedItem[];
};

export type Intake = {
  patient_id: string;
  mode: string | null;
  submitted_at: string | null;
  share_with_future_providers: boolean | null;
  acting_as?: string;
  sections: SectionState[];
};

/** Reads the intake as the patient/proxy (no facility) or as staff (facility given). Null when refused. */
export async function loadIntake(
  supabase: SupabaseClient,
  opts: { patientId: string | null; facilityId?: string },
): Promise<{ intake: Intake | null; error: string | null }> {
  const res = opts.facilityId
    ? await supabase.rpc("api_get_patient_intake", { p_patient_id: opts.patientId, p_facility_id: opts.facilityId })
    : await supabase.rpc("api_get_my_intake", { p_patient_id: opts.patientId });
  if (res.error || !res.data) return { intake: null, error: res.error?.message ?? "request_failed" };
  return { intake: res.data as Intake, error: null };
}

export function intakeLoadMessage(error: string | null, fallback: string): string {
  return error === "proxy_intake_locked"
    ? "This person has protected their health history. They can complete it from their own account."
    : `${fallback} ${refusal(error)}`;
}

export const sectionOf = (intake: Intake, key: string) => intake.sections.find((s) => s.key === key);

/** A section counts as answered once completed, skipped or declined (same rule as the reception list). */
export function progress(intake: Intake) {
  const done = SECTION_KEYS.filter((k) => ["completed", "skipped", "declined"].includes(sectionOf(intake, k)?.status ?? "")).length;
  return { done, total: SECTION_KEYS.length, pct: Math.round((100 * done) / SECTION_KEYS.length) };
}

export function firstOpenSection(intake: Intake): IntakeSection | "review" {
  return SECTION_KEYS.find((k) => !["completed", "skipped", "declined"].includes(sectionOf(intake, k)?.status ?? "")) ?? "review";
}

export function neighbours(section: IntakeSection) {
  const i = SECTION_KEYS.indexOf(section);
  return { prev: i > 0 ? SECTION_KEYS[i - 1] : null, next: i < SECTION_KEYS.length - 1 ? SECTION_KEYS[i + 1] : "review" };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `?for=<patient id>` lets an active proxy fill in a dependent's history; the database checks the link. */
export function forParam(raw: string | string[] | undefined): string | null {
  return typeof raw === "string" && UUID_RE.test(raw) ? raw : null;
}
