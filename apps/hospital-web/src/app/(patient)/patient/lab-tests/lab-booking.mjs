// Pure helpers for the patient lab booking form (wave 13, Track 6). Tested by scripts/lab-booking.test.mjs.
import { formatMoney } from "../../../../lib/money.mjs";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[0-9 -]{7,20}$/;

export const bookingStatusLabels = {
  requested: "Waiting for the lab",
  confirmed: "Confirmed",
  collected: "Sample collected",
  cancelled: "Cancelled",
  no_show: "Missed",
};

export const cancelReasons = {
  cannot_attend: "I can no longer make it",
  booked_elsewhere: "I booked at another lab",
  no_longer_needed: "I no longer need this test",
  other: "Another reason",
};

/** Price in minor units (paisa) to a display string, or null when the lab does not publish one. */
export function formatPrice(minor, currency = "PKR") {
  if (minor === null || minor === undefined || !Number.isFinite(Number(minor))) return null;
  return formatMoney(Number(minor) / 100, currency);
}

/**
 * Turns the booking form into RPC arguments. Times are Pakistan wall time.
 * shortcut: Pakistan has one fixed offset (+05:00, no daylight saving); use the lab's
 * facility timezone if Wumi ever lists labs outside Pakistan.
 */
export function parseBookingForm(fields, now = new Date()) {
  const text = (key) => String(fields[key] ?? "").trim();
  const mode = text("mode");
  if (mode !== "walk_in" && mode !== "home_collection") return { ok: false, code: "invalid_argument" };
  if (!DATE.test(text("date")) || !TIME.test(text("time"))) return { ok: false, code: "invalid_argument" };
  const slot = new Date(`${text("date")}T${text("time")}:00+05:00`);
  if (Number.isNaN(slot.getTime())) return { ok: false, code: "invalid_argument" };
  const ahead = slot.getTime() - now.getTime();
  if (ahead < -5 * 60_000) return { ok: false, code: "slot_in_past" };
  if (ahead > 30 * 24 * 3_600_000) return { ok: false, code: "slot_too_far" };

  if (mode === "walk_in") return { ok: true, mode, slotStart: slot.toISOString(), address: null };
  const address = {
    line1: text("line1"), area: text("area") || null, city: text("city"),
    landmark: text("landmark") || null, contact_phone: text("contact_phone"),
  };
  if (address.line1.length < 5 || address.line1.length > 200 || address.city.length < 2 || address.city.length > 80
      || !PHONE.test(address.contact_phone)) {
    return { ok: false, code: "address_required" };
  }
  return { ok: true, mode, slotStart: slot.toISOString(), address };
}
