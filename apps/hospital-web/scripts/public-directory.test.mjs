// Wave 13 · Track 4: pure helpers for the public care directory. All names and numbers are synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import {
  clientIpFrom, facilityJsonLd, formatFee, isPublicDirectoryPath, jsonLdText, listingPath, practitionerJsonLd, PROHIBITED_CLAIM, searchArgs,
} from "../src/lib/public-directory.mjs";
import { workstationRetryPath } from "../src/lib/workstation-retry.ts";

const BASE = "https://app.example.test";

test("only directory paths are public, by prefix", () => {
  for (const p of ["/find-care", "/find-care/dermatology", "/doctors/dr-a", "/dentists/x-1", "/clinics/c", "/hospitals/h", "/labs/l", "/join", "/join/doctor"]) {
    assert.equal(isPublicDirectoryPath(p), true, p);
  }
  for (const p of ["/doctors/", "/doctors", "/find-carex", "/joinus", "/patient/book/dr-a", "/platform", "/", null, 7]) {
    assert.equal(isPublicDirectoryPath(p), false, String(p));
  }
});

test("sign-in returns to a booking or practice setup, never with a query", () => {
  assert.equal(workstationRetryPath("/patient/book/dr-amna-lahore"), "/patient/book/dr-amna-lahore");
  assert.equal(workstationRetryPath("/practice/setup"), "/practice/setup");
  assert.equal(workstationRetryPath("/patient/book/dr-amna?facility=x"), "/");
  assert.equal(workstationRetryPath("/patient/book/../platform"), "/");
  assert.equal(workstationRetryPath("https://evil.test/patient/book/a"), "/");
});

test("listingPath only builds known kinds and clean slugs", () => {
  assert.equal(listingPath("dentist", "dr-b-2"), "/dentists/dr-b-2");
  assert.equal(listingPath("hospital", "city-hospital"), "/hospitals/city-hospital");
  assert.equal(listingPath("lab", "x"), null);
  assert.equal(listingPath("doctor", "Dr A"), null);
  assert.equal(listingPath("doctor", "a/../b"), null);
  assert.equal(listingPath("__proto__", "a"), null);
});

test("searchArgs drops invalid values instead of sending them", () => {
  const a = searchArgs({ q: " s ", city: "Lahore", kind: "lab", mode: "video", gender: "x", within: "99", cursor: "20", specialty: "Bad Code" });
  assert.deepEqual(a, {
    p_query: null, p_specialty_code: null, p_city: "Lahore", p_kind: null, p_mode: "video", p_gender: null,
    p_language: null, p_available_within_days: null, p_cursor: "20", p_limit: 20,
  });
  const b = searchArgs({ q: "skin", within: "0", kind: "dentist", specialty: "ignored" }, "dermatology");
  assert.equal(b.p_query, "skin");
  assert.equal(b.p_available_within_days, 0);
  assert.equal(b.p_kind, "dentist");
  assert.equal(b.p_specialty_code, "dermatology");
  assert.equal(searchArgs({ q: ["a", "b"] }).p_query, null);
});

test("formatFee shows rupees from minor units, PKR only", () => {
  assert.equal(formatFee({ amount_minor: 250000, currency: "PKR" }), "Rs 2,500");
  assert.equal(formatFee({ amount_minor: 2500.5, currency: "PKR" }), null);
  assert.equal(formatFee({ amount_minor: 100, currency: "USD" }), null);
  assert.equal(formatFee(null), null);
});

test("client IP is the first forwarded hop, bounded", () => {
  assert.equal(clientIpFrom("203.0.113.9, 10.0.0.1", "10.0.0.2"), "203.0.113.9");
  assert.equal(clientIpFrom(null, " 198.51.100.4 "), "198.51.100.4");
  assert.equal(clientIpFrom(null, null), "unknown");
  assert.equal(clientIpFrom("x".repeat(500), null).length, 64);
});

const card = {
  kind: "doctor", slug: "dr-test-person", title: "Dr.", display_name: "Test Person", specialties: [{ code: "dermatology", display: "Dermatology" }],
  area: "Gulberg", city: "Lahore", languages: ["Urdu"], fee: { amount_minor: 200000, currency: "PKR" },
  verification: { pmdc_verified: true, pmdc_registration_no: "00000-P", verified_on: "2026-12-01" },
  practice_name: "Test Clinic", photo_url: "https://storage.example.test/p.jpg",
};
const facility = {
  kind: "hospital", slug: "test-hospital", name: "Test </script><b>Hospital", description: "A & B", photos: [],
  services: [], hours: { mon: [{ open: "09:00", close: "17:00" }], xyz: [{ open: "1", close: "2" }] },
  address: { area: null, city: "Karachi", province: "Sindh" }, appointment_phone: "+922100000000",
  map_pin: { lat: 24.86, lng: 67.0 }, departments: ["Cardiology"], practitioners: [],
};
const RATING_KEYS = /"(aggregateRating|review|reviewCount|ratingValue|bestRating)"/;

test("JSON-LD types: Physician, Dentist, MedicalClinic, Hospital; never ratings", () => {
  const types = [
    practitionerJsonLd(card, BASE), practitionerJsonLd({ ...card, kind: "dentist" }, BASE),
    facilityJsonLd({ ...facility, kind: "clinic" }, BASE), facilityJsonLd(facility, BASE),
  ];
  assert.deepEqual(types.map((t) => t["@type"]), ["Physician", "Dentist", "MedicalClinic", "Hospital"]);
  for (const ld of types) {
    assert.equal(ld["@context"], "https://schema.org");
    assert.ok(ld.url.startsWith(BASE + "/"));
    assert.doesNotMatch(JSON.stringify(ld), RATING_KEYS);
  }
  const doc = types[0];
  assert.equal(doc.priceRange, "Rs 2,000");
  assert.equal(doc.image, "https://storage.example.test/p.jpg");
  assert.equal(doc.identifier.value, "00000-P");
  const hosp = types[3];
  assert.equal(hosp.openingHoursSpecification.length, 1, "unknown day keys are dropped");
  assert.equal(hosp.openingHoursSpecification[0].dayOfWeek, "https://schema.org/Monday");
  assert.deepEqual(hosp.availableService, [{ "@type": "MedicalSpecialty", name: "Cardiology" }]);
  assert.equal(types[2].availableService, undefined, "departments are hospital-only");
});

test("jsonLdText cannot break out of the script element", () => {
  const text = jsonLdText(facilityJsonLd(facility, BASE));
  assert.doesNotMatch(text, /[<>&]/);
  assert.equal(JSON.parse(text).name, "Test </script><b>Hospital");
  assert.equal(JSON.parse(text).description, "A & B");
});

test("browser claim check matches the database's prohibited words", () => {
  for (const t of ["The best hospital", "No. 1 in Islamabad", "guaranteed results", "#1 lab", "100% cure", "world-class care", "Miracle cures"]) assert.match(t, PROHIBITED_CLAIM, t);
  for (const t of ["Emergency care and inpatient wards", "Bestway Road clinic", "Cardiology, Medicine", "Open 24 hours"]) assert.doesNotMatch(t, PROHIBITED_CLAIM, t);
});
