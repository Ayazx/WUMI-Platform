import { test } from "node:test";
import assert from "node:assert/strict";
import { validateJsonSchema } from "../src/lib/ai-prompt-registry.mjs";

const base = {
  type: "object",
  properties: {
    text: { type: "string", minLength: 1 },
    patient_id: { type: "string", pattern: "^cptn_[0-9a-f]{8}$" },
    count: { type: "integer", minimum: 0 },
    labels: { type: "array", items: { type: "string", enum: ["a", "b"] } },
  },
  required: ["text"],
  additionalProperties: false,
};

test("valid payload passes", () => {
  const ok = validateJsonSchema(base, { text: "hi", patient_id: "cptn_12345678", count: 2, labels: ["a"] });
  assert.equal(ok.ok, true);
});

test("missing required fields, bad types, invalid enum and unknown fields are rejected", () => {
  const bad = validateJsonSchema(base, { patient_id: "cptn_12345678" });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes("required")));

  const badType = validateJsonSchema(base, { text: 123 });
  assert.equal(badType.ok, false);

  const badEnum = validateJsonSchema(base, { text: "hi", labels: ["c"] });
  assert.equal(badEnum.ok, false);

  const badUnknown = validateJsonSchema(base, { text: "hi", another: 1 });
  assert.equal(badUnknown.ok, false);
});

test("incompatible schema version is an error when handled by caller logic", () => {
  // Deterministic contract: a newer output_schema_version may fail parse below; the DB/RPC
  // is authoritative, this tests the pure validator path for an incompatible shape.
  const newer = { ...base, required: ["text", "extra_required_field"] };
  const r = validateJsonSchema(newer, { text: "hi" });
  assert.equal(r.ok, false);
});

test("required is enforced even when additionalProperties is true", () => {
  const openSchema = {
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"],
    additionalProperties: true,
  };
  assert.equal(validateJsonSchema(openSchema, { extra: 1 }).ok, false);
  assert.equal(validateJsonSchema(openSchema, { text: "ok", extra: 1 }).ok, true);
});

test("minLength, pattern, and minimum constraints are enforced", () => {
  assert.equal(validateJsonSchema(base, { text: "" }).ok, false);
  assert.equal(validateJsonSchema(base, { text: "ok", patient_id: "bad_id" }).ok, false);
  assert.equal(validateJsonSchema(base, { text: "ok", patient_id: "cptn_abcdef01" }).ok, true);
  assert.equal(validateJsonSchema(base, { text: "ok", count: -1 }).ok, false);
  assert.equal(validateJsonSchema(base, { text: "ok", count: 0 }).ok, true);
});

test("oneOf requires exactly one matching variant for objects", () => {
  const schema = {
    oneOf: [
      { type: "object", properties: { kind: { type: "string", enum: ["a"] }, a: { type: "integer" } }, required: ["kind", "a"], additionalProperties: false },
      { type: "object", properties: { kind: { type: "string", enum: ["b"] }, b: { type: "string" } }, required: ["kind", "b"], additionalProperties: false },
    ],
  };
  assert.equal(validateJsonSchema(schema, { kind: "a", a: 1 }).ok, true);
  assert.equal(validateJsonSchema(schema, { kind: "c" }).ok, false);

  const ambiguous = {
    oneOf: [
      { type: "object", properties: { x: { type: "integer" } }, required: ["x"] },
      { type: "object", properties: { x: { type: "number" } }, required: ["x"] },
    ],
  };
  assert.equal(validateJsonSchema(ambiguous, { x: 1 }).ok, false);
});
