import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRegistration, normalizeCnic, normalizePhone } from "../src/lib/patient-registration.mjs";

test("CNIC format validation", () => {
  assert.equal(normalizeCnic("3320012345678"), "3320012345678");
  assert.equal(normalizeCnic("33200-1234567-8"), "3320012345678");
  assert.equal(normalizeCnic("03001234567"), null); // not 13 digits
  assert.equal(normalizeCnic("0300-1234567"), null); // 11 digits is not a valid CNIC
  assert.equal(normalizeCnic("123320012345678"), null); // >13 digits must not silently truncate
});

test("phone normalization handles +92, 0092, and 03xx strictly", () => {
  assert.equal(normalizePhone("03001234567"), "03001234567");
  assert.equal(normalizePhone("+923001234567"), "03001234567");
  assert.equal(normalizePhone("+92 300 1234567"), "03001234567");
  assert.equal(normalizePhone("00923001234567"), "03001234567");
  assert.equal(normalizePhone("923001234567"), "03001234567");
  assert.equal(normalizePhone("030012345"), null);
  assert.equal(normalizePhone("+441234567890"), null);
  assert.equal(normalizePhone("a"), null);
});

test("registration validation rejects missing fields and invalid combos", () => {
  const bad = validateRegistration({});
  assert.ok(bad.errors.length > 0);
  const ok = validateRegistration({
    givenName: "Sana", familyName: "Iqbal", cnic: "3320012345678",
    birthDate: "1988-09-14", gender: "female", phone: "03001234567",
  });
  assert.equal(ok.ok, true);
});
