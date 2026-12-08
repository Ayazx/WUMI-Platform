// Wave 13 Track 6: pure helpers behind patient lab booking and the lab test menu desk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBookingForm, formatPrice } from "../src/app/(patient)/patient/lab-tests/lab-booking.mjs";
import { rupeesToMinor, offeringPayload, areasPayload } from "../src/app/(shell)/lab/menu/lab-menu.mjs";

const now = new Date("2026-12-07T04:00:00Z"); // 09:00 in Pakistan

test("a walk-in booking turns Pakistan wall time into an instant", () => {
  const r = parseBookingForm({ mode: "walk_in", date: "2026-12-08", time: "08:30" }, now);
  assert.deepEqual(r, { ok: true, mode: "walk_in", slotStart: "2026-12-08T03:30:00.000Z", address: null });
});

test("a time in the past or beyond 30 days is refused", () => {
  assert.deepEqual(parseBookingForm({ mode: "walk_in", date: "2026-12-06", time: "08:00" }, now), { ok: false, code: "slot_in_past" });
  assert.deepEqual(parseBookingForm({ mode: "walk_in", date: "2027-02-01", time: "08:00" }, now), { ok: false, code: "slot_too_far" });
  assert.equal(parseBookingForm({ mode: "walk_in", date: "2026-12-08", time: "25:00" }, now).ok, false);
});

test("home collection needs an address line, city and a phone number", () => {
  const base = { mode: "home_collection", date: "2026-12-08", time: "08:30" };
  assert.deepEqual(parseBookingForm({ ...base, line1: "House 1", city: "Lahore" }, now), { ok: false, code: "address_required" });
  const ok = parseBookingForm({ ...base, line1: "House 1, Street 2", area: "Gulberg", city: "Lahore", contact_phone: "0300 0000000" }, now);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.address, { line1: "House 1, Street 2", area: "Gulberg", city: "Lahore", landmark: null, contact_phone: "0300 0000000" });
});

test("an unknown mode is refused", () => {
  assert.deepEqual(parseBookingForm({ mode: "drone", date: "2026-12-08", time: "08:30" }, now), { ok: false, code: "invalid_argument" });
});

test("prices are shown from minor units, or not at all", () => {
  assert.equal(formatPrice(45000), "PKR 450.00");
  assert.equal(formatPrice(null), null);
});

test("rupees typed by lab staff become exact minor units", () => {
  assert.equal(rupeesToMinor("450"), 45000);
  assert.equal(rupeesToMinor("1,250.5"), 125050);
  assert.equal(rupeesToMinor(""), null);
  assert.equal(rupeesToMinor("12.345"), undefined);
  assert.equal(rupeesToMinor("-5"), undefined);
});

test("the offering form only enables self-ordering for tests that never need an order", () => {
  const fields = { loinc_code: "2093-3", name: "Cholesterol", specimen: "Serum", price: "600", requires_order: "always", self_order: "on" };
  assert.equal(offeringPayload(fields).payload.self_order_enabled, false);
  assert.equal(offeringPayload({ ...fields, requires_order: "never" }).payload.self_order_enabled, true);
  assert.equal(offeringPayload({ ...fields, price: "abc" }).error, "invalid_offering_field");
  assert.equal(offeringPayload({ ...fields, offering_id: "x" }).payload.loinc_code, undefined);
});

test("home collection rows skip blanks and split areas", () => {
  const r = areasPayload([{ city: "Lahore", areas: "Gulberg, Johar Town", fee: "300", hours: "" }, { city: "" }]);
  assert.deepEqual(r, { areas: [{ city: "Lahore", areas: ["Gulberg", "Johar Town"], fee_minor: 30000, hours: null }] });
  assert.equal(areasPayload([{ city: "Lahore", fee: "x" }]).error, "invalid_argument");
});
