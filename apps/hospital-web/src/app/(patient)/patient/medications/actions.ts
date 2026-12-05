"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { refusal, publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export async function addAssertedFact(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const kindRaw = String(formData.get("kind") ?? "").trim();
  const kind = kindRaw === "allergy" ? "allergy" : "condition";
  const display = String(formData.get("display") ?? "").trim();
  const clinicalStatus =
    String(formData.get("clinicalStatus") ?? "active").trim() || "active";
  const noteInput = String(formData.get("note") ?? "").trim();

  // api_add_my_asserted_fact requires non-empty p_note when p_code_code is NULL
  const combinedNote =
    noteInput && display && !noteInput.toLowerCase().includes(display.toLowerCase())
      ? `${display} — ${noteInput}`
      : noteInput || display;

  if (!combinedNote) {
    redirect("/patient/medications?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_add_my_asserted_fact", {
    p_kind: kind,
    p_code_system: null,
    p_code_code: null,
    p_code_display: display || null,
    p_clinical_status: clinicalStatus,
    p_note: combinedNote,
    p_base_version: 0,
  });

  if (error) {
    redirect(`/patient/medications?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient/medications");
  revalidatePath("/patient/card");
  redirect("/patient/medications?ok=added");
}

export async function updateAssertedFact(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const kind = String(formData.get("kind") ?? "").trim();
  const id = String(formData.get("id") ?? "").trim();
  const clinicalStatus =
    String(formData.get("clinicalStatus") ?? "").trim() || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!id || (kind !== "allergy" && kind !== "condition")) {
    redirect("/patient/medications?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_update_my_asserted_fact", {
    p_kind: kind,
    p_id: id,
    p_clinical_status: clinicalStatus,
    p_note: note,
    p_base_version: 0,
  });

  if (error) {
    redirect(`/patient/medications?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient/medications");
  revalidatePath("/patient/card");
  redirect("/patient/medications?ok=updated");
}

export async function deleteAssertedFact(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const kind = String(formData.get("kind") ?? "").trim();
  const id = String(formData.get("id") ?? "").trim();

  if (!id || (kind !== "allergy" && kind !== "condition")) {
    redirect("/patient/medications?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_delete_my_asserted_fact", {
    p_kind: kind,
    p_id: id,
    p_base_version: 0,
  });

  if (error) {
    redirect(`/patient/medications?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient/medications");
  revalidatePath("/patient/card");
  redirect("/patient/medications?ok=deleted");
}

export type MedicationActionResult = {
  ok: boolean;
  error?: string;
  message?: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADHERENCE_STATUSES = ["taken", "skipped", "delayed"];
const PATIENT_NOTE_MAX = 500;
const ADHERENCE_NOTE_MAX = 300;

function revalidateMedicationViews(): void {
  revalidatePath("/patient/medications");
  revalidatePath("/patient");
  revalidatePath("/pharmacy");
  revalidatePath("/worklist");
  revalidatePath("/patients/[id]", "page");
}

function readString(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

export async function requestPrescriptionRefillAction(
  _prevState: MedicationActionResult | null,
  formData: FormData,
): Promise<MedicationActionResult> {
  const medicationRequestId = readString(formData, "medicationRequestId");
  const patientNote = readString(formData, "patientNote");

  if (!UUID_RE.test(medicationRequestId)) {
    return {
      ok: false,
      error: "That medication could not be found. Reload the page and try again.",
    };
  }
  if (patientNote.length > PATIENT_NOTE_MAX) {
    return {
      ok: false,
      error: `Keep the note to ${PATIENT_NOTE_MAX} characters or fewer.`,
    };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_request_prescription_refill", {
    p_medication_request_id: medicationRequestId,
    p_patient_note: patientNote.length > 0 ? patientNote : null,
  });
  if (error) return { ok: false, error: refusal(error.message) };

  revalidateMedicationViews();
  return { ok: true, message: "Refill requested. Your clinic will review it." };
}

export async function cancelPrescriptionRefillAction(
  _prevState: MedicationActionResult | null,
  formData: FormData,
): Promise<MedicationActionResult> {
  const refillRequestId = readString(formData, "refillRequestId");
  if (!UUID_RE.test(refillRequestId)) {
    return {
      ok: false,
      error: "That refill request could not be found. Reload the page and try again.",
    };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_cancel_prescription_refill", {
    p_refill_request_id: refillRequestId,
  });
  if (error) return { ok: false, error: refusal(error.message) };

  revalidateMedicationViews();
  return { ok: true, message: "Refill request cancelled." };
}

export async function logMedicationAdherenceAction(
  _prevState: MedicationActionResult | null,
  formData: FormData,
): Promise<MedicationActionResult> {
  const medicationRequestId = readString(formData, "medicationRequestId");
  const status = readString(formData, "status");
  const note = readString(formData, "note");
  const takenAtRaw = readString(formData, "takenAt");

  if (!UUID_RE.test(medicationRequestId)) {
    return {
      ok: false,
      error: "That medication could not be found. Reload the page and try again.",
    };
  }
  if (!ADHERENCE_STATUSES.includes(status)) {
    return { ok: false, error: "Choose taken, skipped, or delayed." };
  }
  if (note.length > ADHERENCE_NOTE_MAX) {
    return {
      ok: false,
      error: `Keep the note to ${ADHERENCE_NOTE_MAX} characters or fewer.`,
    };
  }

  const params: Record<string, unknown> = {
    p_medication_request_id: medicationRequestId,
    p_status: status,
    p_note: note.length > 0 ? note : null,
  };
  // Omit p_taken_at when not supplied so the RPC default (now()) applies.
  if (takenAtRaw) {
    const parsed = Date.parse(takenAtRaw);
    if (Number.isNaN(parsed)) {
      return { ok: false, error: "That check-in time is not valid." };
    }
    params.p_taken_at = new Date(parsed).toISOString();
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_log_medication_adherence", params);
  if (error) return { ok: false, error: refusal(error.message) };

  revalidateMedicationViews();
  return { ok: true, message: "Check-in saved." };
}
