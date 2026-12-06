// Every product, registration number, URL and version below is SYNTHETIC test data.
// None of it is a real DRAP or FDA registration.
import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SNAPSHOT_BYTES,
  SNAPSHOT_FORMAT,
  isDigest,
  parseCsv,
  parseSnapshot,
  sha256Hex,
  validateSnapshot,
} from "../src/app/(shell)/platform/catalog-import/snapshot.ts";

const future = new Date(Date.now() + 30 * 86_400_000).toISOString();
const product = (overrides = {}) => ({
  registration_id: "SYN-TEST-001",
  generic_name: "Paracetamol",
  brand_name: null,
  manufacturer: "Synthetic maker",
  strength: "500 mg",
  dosage_form: "tablet",
  route: "oral",
  release_characteristic: "immediate release",
  formulary_code: "PARA-500",
  ...overrides,
});
const envelope = (products, overrides = {}) => ({
  format: SNAPSHOT_FORMAT,
  synthetic: true,
  country_code: "PK",
  authority: "DRAP",
  source_url: "https://registry.example.invalid/synthetic",
  source_version: "SYNTHETIC-1",
  valid_until: future,
  products,
  ...overrides,
});
const meta = { countryCode: "PK", sourceUrl: "https://registry.example.invalid/synthetic", sourceVersion: "SYNTHETIC-CSV", validUntil: future };
const HEADER = "registration_id,generic_name,brand_name,manufacturer,strength,dosage_form,route,release_characteristic,formulary_code";

test("SHA-256 matches the FIPS 180-2 test vectors over UTF-8 bytes", async () => {
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(await sha256Hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  // One changed byte changes the digest: a tampered feed can never match.
  assert.notEqual(await sha256Hex('{"a":1}'), await sha256Hex('{"a":2}'));
  // Non-ASCII text is hashed as UTF-8, the same bytes the authority published.
  assert.equal((await sha256Hex("é")).length, 64);
});

test("digest input is accepted in either case and nothing else passes", () => {
  assert.equal(isDigest("BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD"), true);
  assert.equal(isDigest("ba7816bf"), false);
  assert.equal(isDigest("z".repeat(64)), false);
});

test("CSV parser handles quotes, doubled quotes, embedded commas and newlines, CRLF and a BOM", () => {
  const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\nlast,,\n');
  assert.deepEqual(rows, [
    ["a", "b", "c"],
    ["x, y", 'say "hi"', "line1\nline2"],
    ["last", "", ""],
  ]);
  assert.throws(() => parseCsv('a,"unterminated\n'), /csv_unterminated_quote/);
});

test("a clean JSON snapshot parses with no problems", () => {
  const text = JSON.stringify(envelope([product(), product({ registration_id: "SYN-TEST-002", formulary_code: "METF-500" })]));
  const { snapshot, errors } = parseSnapshot(text, "json", { countryCode: "PK" });
  assert.deepEqual(errors, []);
  assert.equal(snapshot.products.length, 2);
});

test("IR and ER release characteristics are preserved exactly, and absent stays absent", () => {
  const csv = [
    HEADER,
    "SYN-IR,Paracetamol,,Synthetic maker,500 mg,tablet,oral,immediate release,PARA-500",
    'SYN-ER,Paracetamol,"Synthetic Brand, ER",Synthetic maker,500 mg,tablet,oral,Extended Release,PARA-500',
    "SYN-NONE,Metformin,,Synthetic maker,500 mg,tablet,oral,,METF-500",
  ].join("\n");
  const { snapshot, errors } = parseSnapshot(csv, "csv", meta);
  assert.deepEqual(errors, []);
  assert.equal(snapshot.products[0].release_characteristic, "immediate release");
  assert.equal(snapshot.products[1].release_characteristic, "Extended Release");
  assert.equal(snapshot.products[1].brand_name, "Synthetic Brand, ER");
  assert.equal(snapshot.products[2].release_characteristic, null);

  const json = JSON.stringify(envelope([product({ registration_id: "SYN-ER", release_characteristic: "extended release" })]));
  assert.equal(parseSnapshot(json, "json", { countryCode: "PK" }).snapshot.products[0].release_characteristic, "extended release");
});

test("CSV takes the authority from the country and the source from the form", () => {
  const { snapshot } = parseSnapshot(`${HEADER}\nSYN-1,Paracetamol,,Synthetic maker,500 mg,tablet,oral,,PARA-500`, "csv", meta);
  assert.equal(snapshot.authority, "DRAP");
  assert.equal(snapshot.source_version, "SYNTHETIC-CSV");
  assert.equal(snapshot.format, SNAPSHOT_FORMAT);
});

test("invalid rows are rejected with their row number and field", () => {
  const text = JSON.stringify(envelope([
    product(),
    product({ registration_id: "syn-test-001" }),
    product({ registration_id: "SYN-TEST-003", manufacturer: "  " }),
    product({ registration_id: "SYN-TEST-004", strength: 500 }),
    product({ registration_id: "SYN-TEST-005", route: "x".repeat(101) }),
    "not a product",
  ]));
  const { errors } = parseSnapshot(text, "json", { countryCode: "PK" });
  assert.deepEqual(errors, [
    { row: 2, field: "registration_id", code: "duplicate_registration_id" },
    { row: 3, field: "manufacturer", code: "required" },
    { row: 4, field: "strength", code: "not_text" },
    { row: 5, field: "route", code: "too_long" },
    { row: 6, field: "row", code: "row_not_object" },
  ]);
});

test("a CSV without a required column is refused before any row is read", () => {
  const { snapshot, errors } = parseSnapshot("registration_id,generic_name\nSYN-1,Paracetamol", "csv", meta);
  assert.equal(snapshot, null);
  assert.ok(errors.some((e) => e.field === "formulary_code" && e.code === "missing_column"));
});

test("country, authority, source and expiry are checked on the envelope", () => {
  const codes = (snap, country = "PK") => validateSnapshot(snap, country).map((e) => e.code);
  assert.ok(codes(envelope([product()]), "US").includes("country_mismatch"));
  assert.ok(codes(envelope([product()], { authority: "FDA" })).includes("authority_mismatch"));
  assert.ok(codes(envelope([product()], { country_code: "XX" }), "XX").includes("authority_mismatch"));
  assert.ok(codes(envelope([product()], { source_url: "http://registry.example.invalid" })).includes("invalid_source_url"));
  assert.ok(codes(envelope([product()], { valid_until: "2000-01-01T00:00:00Z" })).includes("snapshot_expired"));
  assert.ok(codes(envelope([product()], { valid_until: "not a date" })).includes("invalid_valid_until"));
  assert.ok(codes(envelope([product()], { format: "something-else" })).includes("unsupported_format"));
  assert.ok(codes(envelope([])).includes("products_required"));
});

test("malformed and oversized input fails closed", () => {
  assert.deepEqual(parseSnapshot("{not json", "json", { countryCode: "PK" }).errors, [
    { row: 0, field: "snapshot", code: "invalid_json" },
  ]);
  assert.deepEqual(parseSnapshot("[]", "json", { countryCode: "PK" }).errors, [
    { row: 0, field: "snapshot", code: "snapshot_not_object" },
  ]);
  assert.equal(parseSnapshot("x".repeat(MAX_SNAPSHOT_BYTES + 1), "json", { countryCode: "PK" }).errors[0].code, "snapshot_too_large");
});
