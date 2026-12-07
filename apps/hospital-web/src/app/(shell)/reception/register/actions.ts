"use server";

import { randomUUID } from "node:crypto";
import { requireActiveFacility } from "@/lib/facility-context";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  validateRegistration,
  normalizeCnic,
  normalizePhone,
  normalizeName,
} from "@/lib/patient-registration.mjs";

export type PossibleDupes = {
  possible: boolean;
  reasons: string[];
  count: number;
};

export type RegisterActionState = {
  status?: "registered" | "already_active" | "duplicate_warning" | "error";
  patientId?: string;
  appId?: string | null;
  claimPath?: string | null;
  claimCode?: string | null;
  dupes?: PossibleDupes | null;
  error?: string | null;
};

type RegisterForm = {
  givenName: string;
  familyName: string;
  cnic: string;
  birthDate: string;
  gender: string;
  phone: string;
  email?: string;
};

function formToFields(d: FormData): RegisterForm {
  return {
    givenName: normalizeName(d.get("givenName") ?? ""),
    familyName: normalizeName(d.get("familyName") ?? ""),
    cnic: String(d.get("cnic") ?? ""),
    birthDate: String(d.get("birthDate") ?? ""),
    gender: String(d.get("gender") ?? ""),
    phone: String(d.get("phone") ?? ""),
    email: String(d.get("email") ?? "").trim(),
  };
}

export async function submitPatientRegistration(
  _prevState: RegisterActionState,
  d: FormData,
): Promise<RegisterActionState> {
  const fields = formToFields(d);
  const intent = String(d.get("intent") ?? "register");
  const confirmDuplicate = String(d.get("confirmDuplicate") ?? "") === "true";

  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);

  if (intent === "check_duplicates") {
    if (!fields.givenName || !fields.familyName || !fields.birthDate) {
      return {
        status: "error",
        error: "Given name, family name, and date of birth are required to check duplicates.",
      };
    }
    const dupeRes = await supabase.rpc("api_find_possible_patient_duplicates", {
      p_given_name: fields.givenName,
      p_family_name: fields.familyName,
      p_birth_date: fields.birthDate,
      p_phone: normalizePhone(fields.phone),
      p_organization_id: facility.organization_id,
    });
    if (dupeRes.error) {
      return { status: "error", error: refusal(dupeRes.error.message) };
    }
    return {
      status: "duplicate_warning",
      dupes: (dupeRes.data ?? null) as PossibleDupes | null,
    };
  }

  const check = validateRegistration(fields);
  if (!check.ok) {
    const labels: Record<string, string> = { given_name: "Given name", family_name: "Family name", cnic: "CNIC", birth_date: "Date of birth", gender: "Gender", phone: "Phone" };
    // The validator speaks in field codes ("gender: required"); reception reads words.
    return { status: "error", error: check.errors.map((e) => e.replace(/^(\w+): required/, (_, k: string) => `${labels[k] ?? k} is required`)).join(" · ") };
  }

  if (!confirmDuplicate) {
    const dupeRes = await supabase.rpc("api_find_possible_patient_duplicates", {
      p_given_name: fields.givenName,
      p_family_name: fields.familyName,
      p_birth_date: fields.birthDate,
      p_phone: normalizePhone(fields.phone),
      p_organization_id: facility.organization_id,
    });
    if (dupeRes.error) return { status: "error", error: refusal(dupeRes.error.message) };
    const dupes = (dupeRes.data ?? null) as PossibleDupes | null;
    if (dupes?.possible) {
      return { status: "duplicate_warning", dupes };
    }
  }

  const res = await supabase.rpc("api_register_patient", {
    p_cnic: normalizeCnic(fields.cnic) ?? fields.cnic,
    p_given_name: fields.givenName,
    p_family_name: fields.familyName,
    p_birth_date: fields.birthDate,
    p_gender: fields.gender,
    p_phone: normalizePhone(fields.phone),
    p_email: fields.email || null,
    p_organization_id: facility.organization_id,
    p_request_id: String(d.get("requestId") ?? "").trim() || randomUUID(),
  });
  if (res.error) {
    return { status: "error", error: refusal(res.error.message) };
  }

  const data = (res.data ?? {}) as {
    status?: string;
    patient_id?: string;
    app_id?: string;
    claim_path?: string;
    claim_code?: string;
  };
  if (data.status === "already_active" && data.patient_id) {
    return {
      status: "already_active",
      patientId: data.patient_id,
    };
  }
  if (data.patient_id) {
    return {
      status: "registered",
      patientId: data.patient_id,
      appId: data.app_id ?? null,
      claimPath: data.claim_path ?? "printed_code",
      claimCode: data.claim_code ?? null,
    };
  }
  return { status: "error", error: refusal("registration_failed") };
}
