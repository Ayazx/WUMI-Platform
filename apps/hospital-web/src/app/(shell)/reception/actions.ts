"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { selectedFacility } from "@/lib/facility-context";
import { normalizeCardInput } from "@/lib/card-input";
import { createServerSupabase } from "@/lib/supabase/server";

export type ReceptionRow = {
  patient_id: string;
  app_id: string | null;
  given_name: string | null;
  family_name: string | null;
  gender: string | null;
  birth_year: number | null;
  cnic_masked: string | null;
  claim_state: string | null;
};

type ClinicalPatient = {
  found?: boolean;
  patient_id?: string;
  app_id?: string;
  given_name?: string | null;
  family_name?: string | null;
  gender?: string | null;
  birth_date?: string | null;
  claim_state?: string | null;
};

export type VerificationStatus = {
  status: string;
  verified_at: string | null;
  service_code: string | null;
  provider_code: string | null;
};

export type ReceptionAppointment = {
  id: string;
  status: "booked" | "arrived";
  start_time_local: string;
  practitioner_label: string | null;
};

export type ReceptionLookupState = {
  searched: boolean;
  rows: ReceptionRow[];
  code: string | null;
  maskHint: string | null;
  verifications: Record<string, VerificationStatus>;
  facilityId: string | null;
  appointments: Record<string, ReceptionAppointment[]>;
  appointmentsUnavailable: boolean;
};

function safeBackPath(raw: FormDataEntryValue | null): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s === "/reception" || s === "/schedule") return s;
  return "/reception";
}

/**
 * POST Server Action for patient lookup so raw CNICs and card tokens never
 * appear in GET URLs or browser history (S-07 / OBS-02).
 */
export async function lookupReceptionPatient(
  _prev: ReceptionLookupState,
  formData: FormData,
): Promise<ReceptionLookupState> {
  const q = normalizeCardInput(String(formData.get("q") ?? ""));
  if (!q) {
    return {
      searched: false,
      rows: [],
      code: "lookup_input_required",
      maskHint: null,
      verifications: {},
      facilityId: null,
      appointments: {},
      appointmentsUnavailable: false,
    };
  }

  const digits = /^(?:\d{13}|\d{5}-\d{7}-\d)$/.test(q) ? q.replace(/\D/g, "") : "";
  const args = {
    p_cnic: digits.length === 13 ? digits : null,
    p_card_token: digits.length === 13 ? null : q,
  };
  const maskHint =
    digits.length === 13 ? `****-${digits.slice(-4)}` : null;

  const supabase = await createServerSupabase();
  let rows: ReceptionRow[] = [];
  let code: string | null = null;

  // Clinicians search through api_lookup_patient, which also resolves App IDs.
  let clinicalPath = false;
  const { data, error } = await supabase.rpc("api_lookup_patient_demographics", args);
  if (!error) {
    rows = (data ?? []) as ReceptionRow[];
  } else if (error.message === "not_authorized") {
    clinicalPath = true;
    const clinical = await supabase.rpc("api_lookup_patient", args);
    if (clinical.error) {
      code = clinical.error.message;
    } else {
      const p = (clinical.data ?? {}) as ClinicalPatient;
      if (p.found && p.patient_id) {
        rows = [
          {
            patient_id: p.patient_id,
            app_id: p.app_id ?? null,
            given_name: p.given_name ?? null,
            family_name: p.family_name ?? null,
            gender: p.gender ?? null,
            birth_year: p.birth_date ? Number(p.birth_date.slice(0, 4)) : null,
            cnic_masked: null,
            claim_state: p.claim_state ?? null,
          },
        ];
      }
    }
  } else {
    code = error.message;
  }

  // Also support WMH- App ID lookups when card_token lookup returned no rows.
  if (!code && !clinicalPath && rows.length === 0 && /^WMH-[A-Z0-9*~$=]+$/i.test(q)) {
    const byAppId = await supabase.rpc("api_find_patient_for_merge", {
      p_app_id: q.toUpperCase(),
    });
    if (byAppId.error && byAppId.error.message !== "not_found") code = byAppId.error.message;
    if (!byAppId.error && byAppId.data && typeof byAppId.data === "object") {
      const p = byAppId.data as {
        id?: string;
        app_id?: string | null;
        given_name?: string | null;
        family_name?: string | null;
        gender?: string | null;
        birth_date?: string | null;
        claimed?: boolean;
      };
      if (p.id) {
        rows = [
          {
            patient_id: p.id,
            app_id: p.app_id ?? null,
            given_name: p.given_name ?? null,
            family_name: p.family_name ?? null,
            gender: p.gender ?? null,
            birth_year: p.birth_date ? Number(p.birth_date.slice(0, 4)) : null,
            cnic_masked: null,
            claim_state: typeof p.claimed === "boolean" ? (p.claimed ? "claimed" : "unclaimed") : null,
          },
        ];
      }
    }
  }

  const organizationId = (await selectedFacility(supabase))?.organization_id ?? null;
  const verifications: Record<string, VerificationStatus> = {};
  if (organizationId && rows.length > 0) {
    const answers = await Promise.all(
      rows.map((r) =>
        supabase
          .rpc("api_list_identity_verifications", {
            p_organization_id: organizationId,
            p_patient_id: r.patient_id,
          })
          .then(({ data: vData }) => ({ id: r.patient_id, data: vData })),
      ),
    );
    for (const a of answers) {
      const list = (a.data ?? []) as VerificationStatus[];
      if (list.length > 0) verifications[a.id] = list[0];
    }
  }

  const appointments: Record<string, ReceptionAppointment[]> = {};
  let appointmentsUnavailable = false;
  if (organizationId && !code && rows.length === 1) {
    const patientId = rows[0].patient_id;
    const result = await supabase.rpc("api_reception_check_in_slots", {
      p_organization_id: organizationId,
      p_patient_id: patientId,
    });
    appointmentsUnavailable = Boolean(result.error) || !Array.isArray(result.data);
    if (!appointmentsUnavailable) appointments[patientId] = result.data as ReceptionAppointment[];
  }

  return {
    searched: true, rows, code, maskHint, verifications,
    facilityId: organizationId, appointments, appointmentsUnavailable,
  };
}

/**
 * Starts an identity verification and says which provider will answer.
 *
 * `p_request_id` is minted per click: the RPC is idempotent on it, so a retried submit returns the
 * same event instead of charging twice. The service code comes from the screen, which only offers
 * services the RPC itself reports as usable.
 */
export async function verifyIdentity(formData: FormData) {
  const back = safeBackPath(formData.get("back"));
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, back);

  const patientId = String(formData.get("patientId") ?? "");
  const serviceCode = String(formData.get("serviceCode") ?? "");

  const { data, error } = await supabase.rpc("api_start_identity_verification", {
    p_organization_id: facility.organization_id,
    p_patient_id: patientId,
    p_service_code: serviceCode,
    p_request_id: crypto.randomUUID(),
  });

  if (error) {
    redirect(`${back}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  const status = (data as { status?: string } | null)?.status ?? "pending";
  revalidatePath("/reception");
  redirect(`${back}?ok=${encodeURIComponent(status)}`);
}
