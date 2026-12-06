"use server";

import { revalidatePath } from "next/cache";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { SECTION_KEYS } from "./labels";
import { validateSection } from "./schema";

/**
 * Server actions shared by the patient wizard (/patient/health-history) and staff-assisted intake
 * (/reception/intake/[patientId]). The database decides who the caller is acting as (self, proxy or
 * staff); these only shape the call. Every save is validated again in the database.
 */

export type IntakeActionResult = { ok: true; version?: number } | { ok: false; error: string; path?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODES = ["self", "proxy", "staff_assisted"] as const;

function patientArg(raw: string | null | undefined): string | null {
  return raw && UUID_RE.test(raw) ? raw : null;
}

function fail(error: { message?: string; details?: string } | null): IntakeActionResult {
  const code = error?.message ?? "";
  // DETAIL carries a key path such as items[2].display, never a value.
  const path = code === "invalid_section_payload" || code === "uncoded_entry_requires_description" ? error?.details : undefined;
  return { ok: false, error: refusal(code), path: path ?? undefined };
}

function revalidateIntake(patientId: string | null) {
  revalidatePath("/patient/health-history", "layout");
  if (patientId) revalidatePath(`/reception/intake/${patientId}`);
}

export async function saveIntakeSection(input: {
  patientId: string | null;
  section: string;
  payload: unknown;
  baseVersion: number;
  requestId: string;
}): Promise<IntakeActionResult> {
  const patientId = patientArg(input.patientId);
  if (!(SECTION_KEYS as string[]).includes(input.section)) return { ok: false, error: refusal("invalid_section") };
  if (!UUID_RE.test(input.requestId) || !Number.isInteger(input.baseVersion)) return { ok: false, error: refusal("invalid_argument") };
  const check = validateSection(input.section, input.payload);
  if (!check.ok) return { ok: false, error: refusal(check.code), path: check.path };

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_save_intake_section", {
    p_patient_id: patientId,
    p_section: input.section,
    p_payload: input.payload,
    p_base_version: input.baseVersion,
    p_request_id: input.requestId,
  });
  if (error) return fail(error);
  revalidateIntake(patientId);
  return { ok: true, version: (data as { version?: number } | null)?.version };
}

export async function skipIntakeSection(input: {
  patientId: string | null;
  section: string;
  status: "skipped" | "declined";
  requestId: string;
}): Promise<IntakeActionResult> {
  const patientId = patientArg(input.patientId);
  if (!UUID_RE.test(input.requestId)) return { ok: false, error: refusal("invalid_argument") };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_set_intake_section_status", {
    p_patient_id: patientId,
    p_section: input.section,
    p_status: input.status,
    p_request_id: input.requestId,
  });
  if (error) return fail(error);
  revalidateIntake(patientId);
  return { ok: true };
}

export async function submitIntake(input: {
  patientId: string | null;
  mode: string;
  share: boolean;
  requestId: string;
}): Promise<IntakeActionResult> {
  const patientId = patientArg(input.patientId);
  if (!(MODES as readonly string[]).includes(input.mode) || !UUID_RE.test(input.requestId)) {
    return { ok: false, error: refusal("invalid_argument") };
  }
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_submit_intake", {
    p_patient_id: patientId,
    p_mode: input.mode,
    p_share_with_future_providers: input.share,
    p_request_id: input.requestId,
  });
  if (error) return fail(error);
  revalidateIntake(patientId);
  return { ok: true };
}

const CODE_SYSTEMS = new Set(["urn:wumi:allergen", "urn:wumi:formulary", "http://hl7.org/fhir/sid/icd-10"]);

export type CodeHit = { system: string; code: string; display: string };

export async function searchIntakeCodes(system: string, query: string): Promise<CodeHit[]> {
  const q = query.trim().slice(0, 80);
  if (!CODE_SYSTEMS.has(system) || q.length < 2) return [];
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_search_codes", { p_system: system, p_query: q, p_limit: 8 });
  return error || !Array.isArray(data) ? [] : (data as CodeHit[]);
}
