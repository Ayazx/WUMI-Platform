"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/billing/dental/stock";
type Operation = "item" | "purchase" | "cancel" | "receive" | "consume" | "expense";

const knownErrors = new Set([
  "not_authorized", "dental_not_enabled", "facility_frozen", "rate_limited",
  "invalid_arguments", "stock_item_exists", "stock_item_not_found", "stock_lot_not_found",
  "purchase_reference_exists", "purchase_not_found", "purchase_has_receipts",
  "receipt_reference_conflict", "purchase_quantity_unavailable", "expired_stock",
  "stock_request_conflict", "stock_not_expired", "insufficient_stock", "expense_reference_conflict",
]);

export async function changeDentalStock(expectedFacility: string, operation: Operation, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);

  const scope = { p_organization_id: facility.id };
  const field = (key: string) => String(form.get(key) ?? "").trim();
  let result;
  switch (operation) {
    case "item":
      result = await supabase.rpc("api_add_dental_stock_item", {
        ...scope, p_sku: field("sku"), p_label: field("label"),
        p_unit: field("unit"), p_reorder_point: field("reorder"),
      });
      break;
    case "purchase":
      result = await supabase.rpc("api_create_dental_purchase", {
        ...scope, p_item_id: field("item"), p_supplier: field("supplier"),
        p_order_ref: field("order"), p_quantity: field("quantity"), p_unit_cost: field("cost"),
      });
      break;
    case "cancel":
      result = await supabase.rpc("api_cancel_dental_purchase", { ...scope, p_purchase_id: field("purchase") });
      break;
    case "receive":
      result = await supabase.rpc("api_receive_dental_stock", {
        ...scope, p_purchase_id: field("purchase"), p_batch: field("batch"),
        p_receipt_ref: field("receipt"), p_expires_on: field("expiry") || null,
        p_quantity: field("quantity"), p_request_id: field("request"),
      });
      break;
    case "consume":
      result = await supabase.rpc("api_use_dental_stock", {
        ...scope, p_lot_id: field("lot"), p_quantity: field("quantity"),
        p_purpose: field("purpose"), p_request_id: field("request"),
      });
      break;
    case "expense":
      result = await supabase.rpc("api_record_dental_expense", {
        ...scope, p_category: field("category"), p_vendor: field("vendor"),
        p_receipt_ref: field("receipt"), p_expense_on: field("date"), p_amount: field("amount"),
      });
      break;
    default:
      notFound();
  }
  if (result.error || result.data?.ok !== true) {
    const error = result.error?.message ?? "";
    redirect(`${path}?err=${knownErrors.has(error) ? error : "write_failed"}`);
  }
  revalidatePath(path);
  redirect(`${path}?saved=${operation}`);
}
