"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { consultationFromForm, readConsultationDocument } from "@/lib/consultation";
import { parseDiagnosisOptionValue } from "@/lib/diagnosis-codes.mjs";
import type { DiagnosisEntry } from "@/components/consultation-diagnosis";
import type { RefillReviewResult } from "@/components/refill-requests-panel";
import { refusal, publicErrorCode } from "@/lib/errors";
import { requestEmergencyGrant } from "@/lib/emergency-grant";
import { requireActiveFacility, selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

async function client() {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);
  return { supabase, organizationId: facility.organization_id };
}

/** Keep a deliberately selected open visit after a chart action or refusal. */
function visitActionLocation(form: FormData, patientId: string, type: "ok" | "err", message: string) {
  const query = new URLSearchParams({ [type]: type === "err" ? publicErrorCode(message) : message });
  const visit = form.get("returnToVisit");
  if (typeof visit === "string" && visit && visit === form.get("encounterId") && !(type === "ok" && message === "signed")) {
    query.set("visit", visit);
  }
  return `/patients/${encodeURIComponent(patientId)}?${query.toString()}`;
}

/** Saves the same encrypted document, note narrative and encounter version together. */
export async function saveEncounter(_previous: { error: string | null }, formData: FormData) {
  const { supabase, organizationId } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "") || null;
  const expectedUpdatedAt = String(formData.get("expectedUpdatedAt") ?? "") || null;
  const reason = String(formData.get("reason") ?? "").trim();
  const assessment = String(formData.get("assessment") ?? "").trim();

  let existing = null;
  if (encounterId) {
    if (!expectedUpdatedAt) return { error: refusal("encounter_conflict") };
    const result = await supabase.rpc("api_read_consultation", {
      p_encounter_id: encounterId,
      p_organization_id: organizationId,
    });
    if (result.error) return { error: refusal(result.error.message) };
    if (result.data?.updated_at !== expectedUpdatedAt) {
      return { error: refusal("encounter_conflict") };
    }
    existing = readConsultationDocument(result.data?.document);
    if (result.data?.document && !existing) {
      return { error: "The saved consultation uses an unsupported format." };
    }
  }
  const document = consultationFromForm(formData, existing);
  if (!document || reason.length > 1000 || assessment.length > 6000
    || (!reason && !assessment && document.fields.length === 0)) {
    return { error: "Enter the reason for the visit or clinical information before saving." };
  }

  const { error, data } = await supabase.rpc("api_save_consultation", {
    p_patient_id: patientId,
    p_organization_id: organizationId,
    p_encounter_id: encounterId,
    p_expected_updated_at: expectedUpdatedAt,
    p_class_code: formData.get("emergency") === "on" ? "EMER" : document.template === "telehealth" ? "VR" : "AMB",
    p_reason: reason || null,
    p_assessment: assessment || null,
    p_document: document,
    p_request_id: encounterId ? null : String(formData.get("requestId") ?? "") || null,
  });
  if (error) return { error: refusal(error.message) };
  if (typeof data !== "string") return { error: "The encounter could not be confirmed. Refresh the chart before retrying." };

  revalidatePath(`/patients/${patientId}`);
  revalidatePath(`/visits/${data}`);
  const query = new URLSearchParams({ ok: "saved", visit: data });
  redirect(`/patients/${encodeURIComponent(patientId)}?${query.toString()}`);
}

/** Signs the encounter version the clinician last reviewed. */
export async function finalizeEncounter(formData: FormData) {
  const { supabase, organizationId } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");
  const expectedUpdatedAt = String(formData.get("expectedUpdatedAt") ?? "") || null;
  if (!expectedUpdatedAt) redirect(visitActionLocation(formData, patientId, "err", "encounter_conflict"));

  const { error } = await supabase.rpc("api_finalize_consultation", {
    p_encounter_id: encounterId,
    p_organization_id: organizationId,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (error) redirect(visitActionLocation(formData, patientId, "err", error.message));

  revalidatePath(`/patients/${patientId}`);
  revalidatePath(`/visits/${encounterId}`);
  // The signed note (and its addendum form) stays open to its author even when the chart is private.
  redirect(`/visits/${encodeURIComponent(encounterId)}?ok=signed`);
}

/** Orders a lab test or procedure against the encounter. */
export async function createOrder(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");
  const targetLabId = String(formData.get("targetLabId") ?? "").trim();

  const { error } = await supabase.rpc("api_create_service_request", {
    p_encounter_id: encounterId,
    p_system: String(formData.get("system") ?? "http://loinc.org"),
    p_code: String(formData.get("code") ?? ""),
    p_display: String(formData.get("display") ?? ""),
    p_reason: String(formData.get("reason") ?? "") || null,
    p_priority: String(formData.get("priority") ?? "routine"),
    p_visibility_scope: targetLabId ? "targeted" : "global",
    p_target_facility_ids: targetLabId ? [targetLabId] : null,
  });
  if (error) redirect(visitActionLocation(formData, patientId, "err", error.message));

  revalidatePath(`/patients/${patientId}`);
  redirect(visitActionLocation(formData, patientId, "ok", "ordered"));
}

/** Issues a prescription using an exact reviewed catalog product or a seeded generic. */
export type InteractionFinding = {
  tier: string; a: string | null; b: string | null; reason: string | null; action: string | null;
};
const SERIOUS_TIERS = new Set(["contraindicated", "major"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Drug-drug findings for a formulary medicine against what the patient takes now, via the safety
 * check's prescribe-time mode. null means the check could not run.
 */
async function formularyInteractions(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>, patientId: string, code: string, productId?: string,
): Promise<InteractionFinding[] | null> {
  // A registered product is checked by the ingredients the prescribing RPC resolves for it (FB-D30).
  const { data: rows, error } = productId
    ? await supabase.rpc("api_catalog_product_ingredients", { p_product_id: productId })
        .then(({ data, error }) => ({ data: ((data ?? []) as string[]).map((ingredient_rxcui) => ({ ingredient_rxcui })), error }))
    : await supabase.from("formulary_ingredients").select("ingredient_rxcui").eq("formulary_code", code);
  if (error) return null;
  const rxcuis = (rows ?? []).map((row) => String(row.ingredient_rxcui));
  // shortcut: an unmapped formulary item has nothing to check here; the pharmacy check flags it.
  if (!rxcuis.length) return [];
  const { data, error: checkError } = await supabase.rpc("api_check_medication_safety", {
    p_patient_id: patientId, p_candidate_ingredient_rxcuis: rxcuis,
  });
  if (checkError) return null;
  const findings = (data as { findings?: (InteractionFinding & { kind?: string })[] } | null)?.findings ?? [];
  return findings.filter((f) => f.kind === "ddi")
    .map(({ tier, a, b, reason, action }) => ({ tier, a, b, reason, action }));
}

/** Live preview for the prescription form (D72). */
export async function checkPrescriptionInteractions(patientId: string, code: string, productId?: string) {
  if (!UUID.test(patientId) || !/^[A-Za-z0-9-]{1,40}$/.test(code)
      || (productId !== undefined && !UUID.test(productId))) return { findings: null };
  const supabase = await createServerSupabase();
  return { findings: await formularyInteractions(supabase, patientId, code, productId) };
}

export async function prescribe(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");
  const productId = String(formData.get("productId") ?? "").trim();
  const targetPharmacyId = String(formData.get("targetPharmacyId") ?? "").trim();
  const doseQuantity = Number(formData.get("doseQuantity"));
  const dispenseQuantity = Number(formData.get("dispenseQuantity"));
  const duration = String(formData.get("durationDays") ?? "").trim();
  const durationDays = duration ? Number(duration) : null;
  const doseUnit = String(formData.get("doseUnit") ?? "").trim();
  const route = String(formData.get("route") ?? "").trim();
  const frequency = String(formData.get("frequency") ?? "").trim();
  const prescription = {
    p_encounter_id: encounterId,
    p_dose_quantity: doseQuantity,
    p_dose_unit: doseUnit,
    p_route: route,
    p_frequency: frequency,
    p_duration_days: durationDays,
    p_dispense_quantity: dispenseQuantity,
    p_refills_allowed: 0,
    p_instructions: String(formData.get("instructions") ?? ""),
    p_allergy_override: formData.get("allergyOverride") === "on",
    p_allergy_override_reason:
      String(formData.get("allergyOverrideReason") ?? "").trim() || null,
    p_visibility_scope: targetPharmacyId ? "targeted" : "global",
    p_target_pharmacy_ids: targetPharmacyId ? [targetPharmacyId] : null,
  };
  if (
    ![doseQuantity, dispenseQuantity].every((value) =>
      Number.isFinite(value) && value >= 0.000001 && value <= 1000000)
    || (durationDays !== null && (!Number.isInteger(durationDays) || durationDays < 1))
    || !doseUnit || doseUnit.length > 50 || !route || route.length > 100
    || !["OD", "BD", "TDS", "QID"].includes(frequency)
    || (prescription.p_allergy_override && !prescription.p_allergy_override_reason)
  ) redirect(visitActionLocation(formData, patientId, "err", "invalid_argument"));

  if (productId) {
    const dispenseUnit = String(formData.get("dispenseUnit") ?? "").trim();
    if (formData.get("marketProductReviewed") !== "on" || !dispenseUnit || dispenseUnit.length > 50) {
      redirect(visitActionLocation(formData, patientId, "err", "medication_product_review_required"));
    }
    const { error } = await supabase.rpc("api_create_catalog_medication_request", {
      ...prescription,
      p_product_id: productId,
      p_selection_signature: String(formData.get("productSignature") ?? ""),
      p_request_key: String(formData.get("prescriptionRequestKey") ?? ""),
      p_dispense_unit: dispenseUnit,
    });
    // The shared copy speaks to the pharmacist; the prescriber needs to choose another medicine.
    if (error) redirect(visitActionLocation(formData, patientId, "err",
      publicErrorCode(error.message) === "contraindicated_blocked" ? "prescribe_contraindicated" : error.message));
  } else {
    const [code] = String(formData.get("medication") ?? "").split("|");
    const { data: generic, error: lookupError } = await supabase
      .from("codes")
      .select("code, display")
      .eq("system", "urn:wumi:formulary")
      .eq("code", code)
      .maybeSingle();
    if (lookupError || !generic) {
      redirect(visitActionLocation(formData, patientId, "err", "medication_product_unavailable"));
    }
    // A contraindicated or major interaction (or a check that could not run) needs the prescriber's
    // explicit review; the pharmacy's safety hold still applies after this.
    const interactions = await formularyInteractions(supabase, patientId, generic.code);
    if ((interactions === null || interactions.some((f) => SERIOUS_TIERS.has(f.tier)))
        && formData.get("interactionReviewed") !== "on") {
      redirect(visitActionLocation(formData, patientId, "err", "interaction_review_required"));
    }
    const { error } = await supabase.rpc("api_create_medication_request", {
      ...prescription,
      p_system: "urn:wumi:formulary",
      p_code: generic.code,
      p_display: generic.display,
      p_priority: "routine",
    });
    if (error) redirect(visitActionLocation(formData, patientId, "err", error.message));
  }

  revalidatePath(`/patients/${patientId}`);
  redirect(visitActionLocation(formData, patientId, "ok", "prescribed"));
}

const VITAL_FIELDS = [
  {
    field: "systolicBp",
    code: "8480-6",
    display: "Systolic blood pressure",
    unit: "mmHg",
  },
  {
    field: "diastolicBp",
    code: "8462-4",
    display: "Diastolic blood pressure",
    unit: "mmHg",
  },
  {
    field: "pulse",
    code: "8867-4",
    display: "Heart rate",
    unit: "beats/min",
  },
  {
    field: "temp",
    code: "8310-5",
    display: "Body temperature",
    unit: "°C",
  },
  {
    field: "weight",
    code: "29463-7",
    display: "Body weight",
    unit: "kg",
  },
] as const;

/** Records one or more LOINC-coded vital sign observations against an open encounter. */
export async function recordVitals(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");

  const entries: { code: string; display: string; unit: string; value: number }[] = [];
  for (const spec of VITAL_FIELDS) {
    const raw = String(formData.get(spec.field) ?? "").trim();
    if (!raw) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) {
      redirect(visitActionLocation(formData, patientId, "err", "invalid_argument"));
    }
    entries.push({
      code: spec.code,
      display: spec.display,
      unit: spec.unit,
      value,
    });
  }

  if (entries.length === 0) {
    redirect(visitActionLocation(formData, patientId, "err", "invalid_argument"));
  }

  for (const entry of entries) {
    const { error } = await supabase.rpc("api_record_observation", {
      p_encounter_id: encounterId,
      p_code_system: "http://loinc.org",
      p_code_code: entry.code,
      p_code_display: entry.display,
      p_value_quantity: entry.value,
      p_value_unit: entry.unit,
    });
    if (error) {
      redirect(visitActionLocation(formData, patientId, "err", error.message));
    }
  }

  revalidatePath(`/patients/${patientId}`);
  redirect(visitActionLocation(formData, patientId, "ok", "vitals"));
}

/** Plain-words diagnosis search across ICD-10, ICD-10-CM and ICD-11 for the visit's diagnosis picker. */
export async function searchDiagnosisCodes(query: string): Promise<DiagnosisEntry[]> {
  const { supabase } = await client();
  const { data, error } = await supabase.rpc("api_search_diagnosis_codes", { p_query: query.slice(0, 120) });
  if (error || !Array.isArray(data)) return [];
  return data.flatMap((row: { system?: unknown; code?: unknown; display?: unknown }) =>
    typeof row.system === "string" && typeof row.code === "string" && typeof row.display === "string"
      ? [{ system: row.system, code: row.code, display: row.display }]
      : []);
}

/**
 * Records a diagnosis against an open encounter: ICD-10 (as before), ICD-10-CM or ICD-11. The database
 * stores the crosswalk alternatives with it.
 */
export async function addDiagnosis(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");
  const parsed = parseDiagnosisOptionValue(formData.get("diagnosis"));
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!parsed) {
    redirect(visitActionLocation(formData, patientId, "err", "invalid_argument"));
  }

  const { error } = await supabase.rpc("api_add_encounter_diagnosis_coded", {
    p_encounter_id: encounterId,
    p_system: parsed.system,
    p_code: parsed.code,
    p_display: parsed.display,
    p_rank: 1,
    p_note: note,
  });
  if (error) redirect(visitActionLocation(formData, patientId, "err", error.message));

  revalidatePath(`/patients/${patientId}`);
  redirect(visitActionLocation(formData, patientId, "ok", "diagnosis"));
}

/** Withdraws a diagnosis added in error while the visit is open (…0289). After signing, use an addendum. */
export async function withdrawDiagnosis(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const diagnosisId = String(formData.get("diagnosisId") ?? "");
  const { error } = await supabase.rpc("api_withdraw_encounter_diagnosis", { p_diagnosis_id: diagnosisId });
  if (error) redirect(visitActionLocation(formData, patientId, "err", error.message));
  revalidatePath(`/patients/${patientId}`);
  redirect(visitActionLocation(formData, patientId, "ok", "diagnosis_withdrawn"));
}

/**
 * Merges a duplicate record into this one (ADR-0012). The database owns every rule — permission,
 * reason, chains, claimed accounts — so this action only resolves the app id a human typed and
 * passes the refusal straight through.
 */
export async function mergeDuplicate(formData: FormData) {
  const { supabase } = await client();
  const survivorId = String(formData.get("patientId") ?? "");
  const appId = String(formData.get("duplicateAppId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  const { data: found, error: findError } = await supabase.rpc("api_find_patient_for_merge", {
    p_app_id: appId,
  });
  if (findError) {
    redirect(`/patients/${survivorId}?err=${encodeURIComponent(publicErrorCode(findError.message))}`);
  }
  const duplicate = (found ?? {}) as { id?: string; merged_into?: string | null };
  if (!duplicate.id) {
    redirect(`/patients/${survivorId}?err=not_found`);
  }
  if (duplicate.merged_into) {
    redirect(`/patients/${survivorId}?err=patient_merged`);
  }

  const { error } = await supabase.rpc("api_merge_patient", {
    p_duplicate_id: duplicate.id,
    p_survivor_id: survivorId,
    p_reason: reason,
  });
  if (error) {
    redirect(`/patients/${survivorId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath(`/patients/${survivorId}`);
  redirect(`/patients/${survivorId}?ok=merged`);
}

/** Sends a pending consent request to the patient for the facility or current practitioner. */
export async function requestPatientConsent(formData: FormData) {
  const supabase = await createServerSupabase();
  const patientId = String(formData.get("patientId") ?? "").trim();
  const rawScope = String(formData.get("scope") ?? "whole").trim();
  const scope = rawScope === "category" ? "category" : "whole";
  const category = String(formData.get("category") ?? "").trim();
  const rawGranteeType = String(formData.get("granteeType") ?? "facility").trim();

  const [
    {
      data: { user },
      error: authError,
    },
    facility,
  ] = await Promise.all([supabase.auth.getUser(), selectedFacility(supabase)]);

  if (authError || !user?.id) {
    redirect(`/patients/${patientId}?err=not_authenticated`);
  }

  const isPractitioner =
    rawGranteeType === "practitioner" || rawGranteeType === "provider";

  if (!isPractitioner && !facility?.id) {
    redirect(`/patients/${patientId}?err=facility_not_available`);
  }

  if (
    scope === "category" &&
    !["encounters", "labs", "prescriptions"].includes(category)
  ) {
    redirect(`/patients/${patientId}?err=invalid_argument`);
  }

  const { error } = await supabase.rpc("api_request_consent", {
    p_patient_id: patientId,
    p_grantee_type: isPractitioner ? "provider" : "facility",
    p_grantee_user_id: isPractitioner ? user.id : null,
    p_grantee_facility_id: !isPractitioner ? facility!.id : null,
    p_scope: scope,
    p_category: scope === "category" && category ? category : null,
  });

  if (error) {
    redirect(`/patients/${patientId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}?ok=consent_requested`);
}

const BREAK_GLASS_REASON_CODES = new Set([
  "emergency_treatment",
  "patient_incapacitated",
  "imminent_harm",
  "care_continuity",
  "other",
]);

export type BreakGlassResult = { ok: boolean; error?: string };

/** Records a high-severity, audited emergency break-glass access grant for a patient record. */
export async function triggerBreakGlass(
  formData: FormData,
): Promise<BreakGlassResult> {
  const supabase = await createServerSupabase();
  const patientId = String(formData.get("patientId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const rawReasonCode = String(
    formData.get("reasonCode") ?? "emergency_treatment",
  ).trim();
  const reasonCode = BREAK_GLASS_REASON_CODES.has(rawReasonCode)
    ? rawReasonCode
    : "emergency_treatment";
  const stepupPassword = String(formData.get("stepupPassword") ?? "");

  if (reason.length < 10) {
    return {
      ok: false,
      error:
        "Emergency break-glass requires a clinical justification of at least 10 characters. (break_glass_reason_too_short)",
    };
  }

  if (!stepupPassword) {
    return {
      ok: false,
      error:
        "Your password was not accepted. Please check it and try again. (reauth_required)",
    };
  }

  const facility = await selectedFacility(supabase);
  const grant = await requestEmergencyGrant(
    supabase, patientId, facility?.organization_id, reason, reasonCode, stepupPassword,
  );
  if (grant.error) return { ok: false, error: refusal(grant.error) };

  revalidatePath(`/patients/${patientId}`);
  return { ok: true };
}

export type ClinicalReferralResult = { ok: boolean; error?: string };

const REFERRAL_PRIORITIES = new Set(["routine", "urgent", "stat"]);

/** Creates a cross-facility or open-specialty clinical referral for this patient. */
export async function createClinicalReferral(
  formData: FormData,
): Promise<ClinicalReferralResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const patientId = String(formData.get("patientId") ?? "").trim();
  const targetSpecialty = String(formData.get("targetSpecialty") ?? "").trim();
  const reasonText = String(formData.get("reasonText") ?? "").trim();
  const rawPriority = String(formData.get("priority") ?? "routine").trim().toLowerCase();
  const priority = REFERRAL_PRIORITIES.has(rawPriority) ? rawPriority : "routine";
  const toFacilityId = String(formData.get("toFacilityId") ?? "").trim() || null;
  const encounterId = String(formData.get("encounterId") ?? "").trim() || null;
  const clinicalNotes = String(formData.get("clinicalNotes") ?? "").trim() || null;

  if (!patientId || !targetSpecialty || reasonText.length < 10) {
    return {
      ok: false,
      error:
        "Select a target specialty and enter at least 10 characters of clinical indication.",
    };
  }

  const { error } = await supabase.rpc("api_create_clinical_referral", {
    p_patient_id: patientId,
    p_from_facility_id: facility.organization_id,
    p_target_specialty: targetSpecialty,
    p_reason_text: reasonText,
    p_priority: priority,
    p_to_facility_id: toFacilityId,
    p_encounter_id: encounterId,
    p_clinical_notes: clinicalNotes,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/worklist");
  revalidatePath("/patient/records");
  revalidatePath("/patient/appointments");
  return { ok: true };
}

export type CarePlanActionResult = { ok: boolean; error?: string };

const CARE_PLAN_CATEGORIES = new Set([
  "diabetes",
  "hypertension",
  "cardiac",
  "respiratory",
  "renal",
  "maternal",
  "general",
]);

const CARE_PLAN_STATUSES = new Set([
  "active",
  "on_hold",
  "completed",
  "cancelled",
]);

/** Creates a chronic care plan for this patient at the active facility. */
export async function createCarePlan(
  formData: FormData,
): Promise<CarePlanActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const patientId = String(formData.get("patientId") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category") ?? "general")
    .trim()
    .toLowerCase();
  const conditionCode =
    String(formData.get("conditionCode") ?? "").trim().toUpperCase() || null;
  const targetMetric = String(formData.get("targetMetric") ?? "").trim();
  const targetValue = String(formData.get("targetValue") ?? "").trim();
  const currentValue = String(formData.get("currentValue") ?? "").trim() || null;
  const rawInterval = Number(formData.get("reviewIntervalDays") ?? 30);
  const nextReviewDate =
    String(formData.get("nextReviewDate") ?? "").trim() || null;
  const careInstructions = String(formData.get("careInstructions") ?? "").trim();

  if (
    !patientId ||
    !title ||
    !CARE_PLAN_CATEGORIES.has(category) ||
    !targetMetric ||
    !targetValue ||
    !Number.isInteger(rawInterval) ||
    rawInterval < 7 ||
    rawInterval > 365 ||
    careInstructions.length < 10
  ) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { error } = await supabase.rpc("api_create_care_plan", {
    p_patient_id: patientId,
    p_facility_id: facility.organization_id,
    p_title: title,
    p_category: category,
    p_target_metric: targetMetric,
    p_target_value: targetValue,
    p_care_instructions: careInstructions,
    p_condition_code: conditionCode,
    p_current_value: currentValue,
    p_review_interval_days: rawInterval,
    p_next_review_date: nextReviewDate,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/patient");
  revalidatePath("/patient/records");
  return { ok: true };
}

/** Updates progress, status, review date, or instructions on a chronic care plan. */
export async function updateCarePlan(
  formData: FormData,
): Promise<CarePlanActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const planId = String(formData.get("planId") ?? "").trim();
  const patientIdHint = String(formData.get("patientId") ?? "").trim();
  const rawStatus = String(formData.get("status") ?? "").trim().toLowerCase();
  const status = rawStatus ? rawStatus : null;
  const currentValue = formData.has("currentValue")
    ? String(formData.get("currentValue") ?? "").trim()
    : null;
  const nextReviewDate =
    String(formData.get("nextReviewDate") ?? "").trim() || null;
  const careInstructions = formData.has("careInstructions")
    ? String(formData.get("careInstructions") ?? "").trim()
    : null;

  if (
    !planId ||
    (status !== null && !CARE_PLAN_STATUSES.has(status)) ||
    (careInstructions !== null && careInstructions.length < 10)
  ) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { data, error } = await supabase.rpc("api_update_care_plan", {
    p_plan_id: planId,
    p_facility_id: facility.organization_id,
    p_status: status,
    p_current_value: currentValue,
    p_next_review_date: nextReviewDate,
    p_care_instructions: careInstructions,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  const updatedPatientId =
    data &&
    typeof data === "object" &&
    typeof (data as { patient_id?: unknown }).patient_id === "string"
      ? (data as { patient_id: string }).patient_id
      : patientIdHint;

  if (updatedPatientId) {
    revalidatePath(`/patients/${updatedPatientId}`);
  }
  revalidatePath("/patient");
  revalidatePath("/patient/records");
  return { ok: true };
}

export type ImmunizationActionResult = { ok: boolean; error?: string };

const IMMUNIZATION_SITES = new Set([
  "left_deltoid",
  "right_deltoid",
  "left_thigh",
  "right_thigh",
  "oral",
  "other",
]);

/** Records a WHO/EPI (CVX-coded) immunization dose for this patient at the active facility. */
export async function recordImmunization(
  formData: FormData,
): Promise<ImmunizationActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const patientId = String(formData.get("patientId") ?? "").trim();
  const vaccineCode = String(formData.get("vaccineCode") ?? "").trim();
  const vaccineName = String(formData.get("vaccineName") ?? "").trim();
  const doseNumber = Number(formData.get("doseNumber") ?? 1);
  const administeredOn = String(formData.get("administeredOn") ?? "").trim();
  const lotNumber = String(formData.get("lotNumber") ?? "").trim() || null;
  const rawSite = String(formData.get("site") ?? "").trim();
  const site = rawSite ? rawSite : null;
  const nextDueDate = String(formData.get("nextDueDate") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (
    !patientId ||
    !vaccineCode ||
    !vaccineName ||
    !Number.isInteger(doseNumber) ||
    doseNumber < 1 ||
    doseNumber > 10 ||
    !administeredOn ||
    (site !== null && !IMMUNIZATION_SITES.has(site))
  ) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { error } = await supabase.rpc("api_record_immunization", {
    p_patient_id: patientId,
    p_facility_id: facility.organization_id,
    p_vaccine_code: vaccineCode,
    p_vaccine_name: vaccineName,
    p_dose_number: doseNumber,
    p_administered_on: administeredOn,
    p_lot_number: lotNumber,
    p_site: site,
    p_next_due_date: nextDueDate,
    p_notes: notes,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/patient/records");
  return { ok: true };
}

export type CareMessageActionResult = { ok: boolean; error?: string };

const CARE_MESSAGE_CATEGORIES = new Set([
  "general",
  "follow_up",
  "lab_question",
  "medication",
  "appointment",
]);

/** Sends a care message from clinic staff at the active facility to this patient. */
export async function sendCareMessage(
  patientId: string,
  formData: FormData,
): Promise<CareMessageActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const targetPatientId = patientId.trim();
  const body = String(formData.get("body") ?? "").trim();
  const rawCategory = String(formData.get("category") ?? "general")
    .trim()
    .toLowerCase();
  const category = CARE_MESSAGE_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "general";
  const replyToId = String(formData.get("replyToId") ?? "").trim() || null;

  if (!targetPatientId || body.length < 2 || body.length > 2000) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { error } = await supabase.rpc("api_send_care_message", {
    p_patient_id: targetPatientId,
    p_facility_id: facility.organization_id,
    p_body: body,
    p_category: category,
    p_reply_to_id: replyToId,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath(`/patients/${targetPatientId}`);
  revalidatePath("/patient/messages");
  return { ok: true };
}

/** Marks incoming patient care messages as read by clinic staff at the active facility. */
export async function markCareMessagesRead(patientId: string): Promise<void> {
  const targetPatientId = patientId.trim();
  if (!targetPatientId) return;

  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) return;

  const { error } = await supabase.rpc("api_mark_care_messages_read", {
    p_patient_id: targetPatientId,
    p_facility_id: facility.organization_id,
  });

  if (!error) {
    revalidatePath(`/patients/${targetPatientId}`);
    revalidatePath("/patient/messages");
  }
}

export type CertificateActionResult = { ok: boolean; error?: string };

const CERTIFICATE_TYPES = new Set([
  "sick_leave",
  "medical_fitness",
  "discharge_summary",
  "vaccination_certificate",
  "referral_letter",
]);

/** Issues a tamper-evident digital medical certificate with a unique WMC-XXXXXXXX verification code. */
export async function issueMedicalCertificate(
  formData: FormData,
): Promise<CertificateActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const patientId = String(formData.get("patientId") ?? "").trim();
  const certificateType = String(formData.get("certificateType") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const summaryText = String(formData.get("summaryText") ?? "").trim();
  const validFrom = String(formData.get("validFrom") ?? "").trim();
  const validUntil = String(formData.get("validUntil") ?? "").trim() || null;
  const encounterId = String(formData.get("encounterId") ?? "").trim() || null;
  const clinicalNotes = String(formData.get("clinicalNotes") ?? "").trim() || null;

  if (
    !patientId ||
    !CERTIFICATE_TYPES.has(certificateType) ||
    title.length < 4 ||
    title.length > 160 ||
    summaryText.length < 10 ||
    summaryText.length > 2000 ||
    !validFrom ||
    (validUntil !== null && validUntil < validFrom)
  ) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { error } = await supabase.rpc("api_issue_medical_certificate", {
    p_patient_id: patientId,
    p_facility_id: facility.organization_id,
    p_certificate_type: certificateType,
    p_title: title,
    p_summary_text: summaryText,
    p_valid_from: validFrom,
    p_valid_until: validUntil,
    p_encounter_id: encounterId,
    p_clinical_notes: clinicalNotes,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/patient/records");
  revalidatePath("/verify");
  return { ok: true };
}

/** Revokes an issued medical certificate with an audited reason (min 10 characters). */
export async function revokeMedicalCertificate(
  formData: FormData,
): Promise<CertificateActionResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const certificateId = String(formData.get("certificateId") ?? "").trim();
  const patientIdHint = String(formData.get("patientId") ?? "").trim();
  const revocationReason = String(formData.get("revocationReason") ?? "").trim();

  if (!certificateId || revocationReason.length < 10) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { data, error } = await supabase.rpc("api_revoke_medical_certificate", {
    p_certificate_id: certificateId,
    p_facility_id: facility.organization_id,
    p_revocation_reason: revocationReason,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  const updatedPatientId =
    data &&
    typeof data === "object" &&
    typeof (data as { patient_id?: unknown }).patient_id === "string"
      ? (data as { patient_id: string }).patient_id
      : patientIdHint;

  if (updatedPatientId) {
    revalidatePath(`/patients/${updatedPatientId}`);
  }
  revalidatePath("/patient/records");
  revalidatePath("/verify");
  return { ok: true };
}

const REFILL_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Approves (+1 refill allowed) or declines a patient prescription refill request at this facility. */
export async function reviewPrescriptionRefill(
  _prevState: RefillReviewResult | null,
  formData: FormData,
): Promise<RefillReviewResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const refillRequestId = String(formData.get("refillRequestId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const decisionNote = String(formData.get("decisionNote") ?? "").trim();

  if (!REFILL_UUID_RE.test(refillRequestId)) {
    return { ok: false, error: refusal("invalid_argument") };
  }
  if (decision !== "approved" && decision !== "declined") {
    return { ok: false, error: refusal("invalid_argument") };
  }
  if (decisionNote.length > 500 || (decision === "declined" && decisionNote.length < 5)) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { data, error } = await supabase.rpc("api_review_prescription_refill", {
    p_refill_request_id: refillRequestId,
    p_facility_id: facility.organization_id,
    p_decision: decision,
    p_decision_note: decisionNote.length > 0 ? decisionNote : null,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  const updatedPatientId =
    data &&
    typeof data === "object" &&
    typeof (data as { patient_id?: unknown }).patient_id === "string"
      ? (data as { patient_id: string }).patient_id
      : null;

  if (updatedPatientId) {
    revalidatePath(`/patients/${updatedPatientId}`);
  }
  revalidatePath("/pharmacy");
  revalidatePath("/patient/medications");
  revalidatePath("/patient");

  return {
    ok: true,
    message:
      decision === "approved"
        ? "Refill approved (+1 refill allowed)."
        : "Refill request declined.",
  };
}
