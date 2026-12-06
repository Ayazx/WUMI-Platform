export const bookingStatusLabels: Record<string, string>;
export const cancelReasons: Record<string, string>;
export function formatPrice(minor: number | null | undefined, currency?: string): string | null;
export type BookingAddress = {
  line1: string; area: string | null; city: string; landmark: string | null; contact_phone: string;
};
export function parseBookingForm(
  fields: Record<string, unknown>,
  now?: Date,
):
  | { ok: true; mode: "walk_in" | "home_collection"; slotStart: string; address: BookingAddress | null }
  | { ok: false; code: string };
