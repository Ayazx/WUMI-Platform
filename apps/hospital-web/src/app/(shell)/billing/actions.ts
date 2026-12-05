"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

async function facilityForInvoice(invoiceId: string, fallbackPath: string) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, fallbackPath);
  const { data: inv, error } = await supabase.rpc("api_get_invoice", {
    p_invoice_id: invoiceId,
  });
  if (error || !inv) {
    redirect(`${fallbackPath}?err=${encodeURIComponent(error?.message ? publicErrorCode(error?.message) : "invoice_not_found")}`);
  }
  const orgId = (inv as { organization_id?: string }).organization_id;
  if (orgId !== facility.organization_id) {
    redirect(`${fallbackPath}?err=not_authorized`);
  }
  return { supabase, organizationId: facility.organization_id };
}

const reason = (data: unknown, error: { message: string } | null) =>
  publicErrorCode(error?.message ?? (data as { reason?: string })?.reason);

/** Opens a draft invoice for the patient on an appointment, then lands on it. */
export async function billAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/queue");

  const { data, error } = await supabase.rpc("api_create_invoice", {
    p_patient_id: String(formData.get("patientId") ?? ""),
    p_organization_id: facility.organization_id,
    p_appointment_id: String(formData.get("appointmentId") ?? "") || null,
  });
  if (error) redirect(`/queue?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  revalidatePath("/billing");
  redirect(`/billing/${(data as { id: string }).id}`);
}

export async function addInvoiceLine(formData: FormData) {
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const { supabase } = await facilityForInvoice(invoiceId, `/billing/${invoiceId}`);

  const { data, error } = await supabase.rpc("api_add_invoice_line", {
    p_invoice_id: invoiceId,
    p_service_id: String(formData.get("serviceId") ?? "") || null,
    p_quantity: Number(formData.get("quantity") ?? 1),
    p_description: String(formData.get("description") ?? "") || null,
    p_unit_price: formData.get("unitPrice") ? Number(formData.get("unitPrice")) : null,
  });

  if (error) redirect(`/billing/${invoiceId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  if (!(data as { added?: boolean })?.added) {
    redirect(`/billing/${invoiceId}?err=${encodeURIComponent(reason(data, null))}`);
  }

  revalidatePath(`/billing/${invoiceId}`);
  redirect(`/billing/${invoiceId}?ok=line`);
}

export async function issueInvoice(formData: FormData) {
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const { supabase } = await facilityForInvoice(invoiceId, `/billing/${invoiceId}`);

  const { data, error } = await supabase.rpc("api_issue_invoice", { p_invoice_id: invoiceId });
  if (error) redirect(`/billing/${invoiceId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  if (!(data as { issued?: boolean })?.issued) {
    redirect(`/billing/${invoiceId}?err=${encodeURIComponent(reason(data, null))}`);
  }

  revalidatePath(`/billing/${invoiceId}`);
  redirect(`/billing/${invoiceId}?ok=issued`);
}

export async function recordPayment(formData: FormData) {
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const { supabase } = await facilityForInvoice(invoiceId, `/billing/${invoiceId}`);

  const { data, error } = await supabase.rpc("api_record_payment", {
    p_invoice_id: invoiceId,
    p_amount: Number(formData.get("amount") ?? 0),
    p_method: String(formData.get("method") ?? "cash"),
    p_reference: String(formData.get("reference") ?? "") || null,
    p_idempotency_key: String(formData.get("idempotencyKey") ?? "") || null,
  });
  if (error) redirect(`/billing/${invoiceId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  if (!(data as { recorded?: boolean })?.recorded) {
    redirect(`/billing/${invoiceId}?err=${encodeURIComponent(reason(data, null))}`);
  }

  revalidatePath(`/billing/${invoiceId}`);
  redirect(`/billing/${invoiceId}?ok=paid`);
}

export async function voidInvoice(formData: FormData) {
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const { supabase } = await facilityForInvoice(invoiceId, `/billing/${invoiceId}`);

  const { data, error } = await supabase.rpc("api_void_invoice", {
    p_invoice_id: invoiceId,
    p_reason: String(formData.get("voidReason") ?? ""),
  });
  if (error) redirect(`/billing/${invoiceId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  if (!(data as { voided?: boolean })?.voided) {
    redirect(`/billing/${invoiceId}?err=${encodeURIComponent(reason(data, null))}`);
  }

  revalidatePath(`/billing/${invoiceId}`);
  redirect(`/billing/${invoiceId}?ok=voided`);
}
