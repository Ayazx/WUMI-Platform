export type PendingOrder = {
  service_request_id: string; test_display: string | null; loinc_code: string | null; ordered_by: string | null;
  ordered_at: string; priority: string | null;
  target_lab: { slug: string; name: string; facility_id: string } | null;
  booking: { booking_id: string; status: string } | null;
};
export type PendingOrders = { patient_id?: string; items: PendingOrder[] };

export type BookingTest = {
  name: string; specimen: string; price_minor: number | null; currency: string | null;
  result: { status: string; issued_at: string | null } | null;
};
export type MyBooking = {
  booking_id: string; status: string; status_reason: string | null; mode: "walk_in" | "home_collection";
  slot_start: string; created_at: string; self_ordered: boolean; home_collection_fee_minor: number | null;
  lab: { name: string; slug: string; timezone: string }; tests: BookingTest[]; needs_prompt_care: boolean;
};
export type MyBookings = { patient_id?: string; booking_open: boolean; items: MyBooking[] };

/** Pakistan wall-clock display of a booking time. */
export function whenText(iso: string, timeZone = "Asia/Karachi") {
  return new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
}
