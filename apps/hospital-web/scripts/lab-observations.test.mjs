import { test } from "node:test";
import assert from "node:assert/strict";
import { buildObservations } from "../src/lib/lab-observations.mjs";

const key = (code, unit = "g/dL", low = "0", high = "999") =>
  `v:|http://loinc.org|${code}|${encodeURIComponent("Client label")}|${unit}|${low}|${high}`;

test("client-supplied reference range cannot change the stored range", () => {
  const entries = [[key("718-7", "g/dL", "0", "999"), "7.1"]];
  const catalog = [{ loinc_code: "718-7", unit: "g/dL", sex: "female", normal_low: 12, normal_high: 16 }];
  const { rows, errors } = buildObservations(entries, {
    orderId: "o1", reportId: "r1", sex: "female", catalog,
    displays: { "718-7": "Hemoglobin" },
  });
  assert.deepEqual(errors, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].p_range_low, 12);
  assert.equal(rows[0].p_range_high, 16);
  assert.equal(rows[0].p_code_display, "Hemoglobin");
  assert.equal(rows[0].p_value_quantity, 7.1);
});

test("sex-specific range wins over both/any", () => {
  const catalog = [
    { loinc_code: "718-7", unit: "g/dL", sex: "both", normal_low: 10, normal_high: 18 },
    { loinc_code: "718-7", unit: "g/dL", sex: "male", normal_low: 13, normal_high: 17 },
  ];
  const { rows } = buildObservations([[key("718-7"), "15"]], {
    orderId: "o1", reportId: "r1", sex: "male", catalog,
  });
  assert.equal(rows[0].p_range_low, 13);
  assert.equal(rows[0].p_range_high, 17);
});

test("non-numeric and blank values are handled safely", () => {
  const { rows, errors } = buildObservations([[key("a"), "abc"], [key("b"), "  "], [key("c"), "3"]], {
    orderId: "o1", reportId: "r1", sex: null, catalog: [],
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Non-numeric value for a/);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].p_code, "c");
});

test("no authoritative range leaves range fields null", () => {
  const { rows } = buildObservations([[key("x", "mg/dL"), "4.5"]], {
    orderId: "o1", reportId: "r1", sex: null, catalog: [],
  });
  assert.equal(rows[0].p_range_low, null);
  assert.equal(rows[0].p_range_high, null);
  assert.equal(rows[0].p_range_unit, null);
});

test("unit mismatch against authoritative range is rejected instead of silently overwritten", () => {
  const catalog = [{ loinc_code: "718-7", unit: "g/dL", sex: "both", normal_low: 12, normal_high: 16 }];
  const { rows, errors } = buildObservations([[key("718-7", "mmol/L"), "7.1"]], {
    orderId: "o1", reportId: "r1", sex: "both", catalog,
  });
  assert.equal(rows.length, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Unit mismatch for 718-7/);
});

test("qualitative coded analytes emit the database's codeable value type with codeable fields", () => {
  const codedKey = `c:|http://loinc.org|5778-6|${encodeURIComponent("Color of Urine")}`;
  const { rows, errors } = buildObservations(
    [[codedKey, "http://snomed.info/sct|371244009|Yellow"]],
    { orderId: "o1", reportId: "r1", sex: null, catalog: [], displays: { "5778-6": "Color of Urine" } },
  );
  assert.deepEqual(errors, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].p_value_type, "codeable");
  assert.equal(rows[0].p_value_codeable_system, "http://snomed.info/sct");
  assert.equal(rows[0].p_value_codeable_code, "371244009");
  assert.equal(rows[0].p_value_codeable_display, "Yellow");
});

test("a sex-specific range is unavailable for a patient outside the matching population", () => {
  const catalog = [{ loinc_code: "718-7", unit: "g/dL", sex: "male", normal_low: 13, normal_high: 18 }];
  const { rows } = buildObservations([["v:|http://loinc.org|718-7|Hemoglobin|g/dL", "10"]],
    { orderId: "o", reportId: "r", sex: "female", catalog });
  assert.equal(rows[0].p_range_low, null);
  assert.equal(rows[0].p_range_high, null);
});

test("only plain decimals are result values (FB-D25)", () => {
  for (const bad of ["6.5 mg/dL", "0x10", "1e3", ""]) {
    const { rows, errors } = buildObservations([[key("2823-3", "mmol/L"), bad]], { orderId: "o", reportId: "r", sex: "female" });
    assert.equal(rows.length, 0, bad);
    if (bad) assert.equal(errors.length, 1, bad);
  }
  const { rows } = buildObservations([[key("2823-3", "mmol/L"), " 6.5 "]], { orderId: "o", reportId: "r", sex: "female" });
  assert.equal(rows[0].p_value_quantity, 6.5);
});
