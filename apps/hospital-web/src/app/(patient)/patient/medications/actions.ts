"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
    redirect(`/patient/medications?err=${encodeURIComponent(error.message)}`);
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
    redirect(`/patient/medications?err=${encodeURIComponent(error.message)}`);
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
    redirect(`/patient/medications?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/patient/medications");
  revalidatePath("/patient/card");
  redirect("/patient/medications?ok=deleted");
}
