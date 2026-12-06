"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";
import { pharmacyErrorCode } from "@/components/pharmacy/copy";

const path = "/pharmacy/inventory";
type Operation = "receive" | "recall" | "return" | "adjust";

export async function changePharmacyInventory(expectedFacility: string, operation: Operation, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);

  const field = (key: string) => String(form.get(key) ?? "").trim();
  const scope = { p_facility_id: facility.id, p_request_id: field("request") };
  let result;
  switch (operation) {
    case "receive":
      result = await supabase.rpc("api_receive_pharmacy_stock", {
        ...scope, p_catalog_product_id: field("product"), p_lot_number: field("lot"),
        p_expiry_date: field("expiry"), p_quantity: field("quantity"), p_unit: field("unit"),
        p_supplier_ref: field("supplier"),
      });
      break;
    case "recall":
      result = await supabase.rpc("api_quarantine_recalled_lot", {
        ...scope, p_lot_id: field("lot"), p_recall_reference: field("reference"),
      });
      break;
    case "return":
      result = await supabase.rpc("api_record_pharmacy_return", {
        ...scope, p_dispense_id: field("dispense"), p_quantity: field("quantity"),
        p_reason_code: field("reason"), p_refund_amount: field("refund") || "0", p_currency: field("currency"),
      });
      break;
    case "adjust":
      result = await supabase.rpc("api_adjust_pharmacy_stock", {
        ...scope, p_lot_id: field("lot"), p_quantity_delta: field("delta"), p_reason: field("reason"),
      });
      break;
    default:
      redirect(`${path}?err=invalid_argument`);
  }
  if (result.error || result.data?.ok !== true) {
    redirect(`${path}?err=${pharmacyErrorCode(result.error?.message)}`);
  }
  revalidatePath(path);
  const affected = operation === "recall" ? `&affected=${Number(result.data.affected_count) || 0}` : "";
  redirect(`${path}?saved=${operation}${affected}`);
}
