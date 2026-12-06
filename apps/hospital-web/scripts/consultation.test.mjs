import assert from "node:assert/strict";
import { test } from "node:test";
import { consultationFromForm, consultationSuggestions } from "../src/lib/consultation.ts";

test("completion keeps denied and laterality qualifiers exactly as entered", () => {
  assert.equal(consultationSuggestions("No chest pai", "symptoms")[0].completion, "No chest pain");
  assert.equal(consultationSuggestions("left base, no whe", "exam")[0].completion, "left base, no wheeze");
  assert.deepEqual(consultationSuggestions("No chest pain ", "symptoms"), []);
  assert.deepEqual(consultationSuggestions("right lower lobe", "exam"), []);
});

test("clinical form stores only deliberate entries and preserves valid unfamiliar fields", () => {
  const form = new FormData();
  form.set("consultationTemplate", "telehealth");
  form.set("clinical-examScope", "not-examined");
  form.set("clinical-allergyReconciliation", "unknown");
  const extra = { key: "mobileContext", label: "Mobile clinic context", value: "Caregiver asked" };
  const document = consultationFromForm(form, { version: 1, template: "acute-gp", fields: [extra] });
  assert.equal(document.template, "telehealth");
  assert.deepEqual(document.fields, [
    { key: "allergyReconciliation", label: "Allergy review", value: "Unknown" },
    { key: "examScope", label: "Examination scope", value: "Not examined" },
    extra,
  ]);
});

test("invalid status values are rejected and retaining existing status requires trusted data", () => {
  const form = new FormData();
  form.set("consultationTemplate", "acute-gp");
  form.set("clinical-diagnosticCertainty", "assume-normal");
  assert.equal(consultationFromForm(form, null), null);
  form.set("clinical-diagnosticCertainty", "__retain__");
  assert.equal(consultationFromForm(form, null), null);
  const preserved = { key: "diagnosticCertainty", label: "Diagnostic certainty", value: "Older pending review status" };
  assert.deepEqual(consultationFromForm(form, { version: 1, template: "acute-gp", fields: [preserved] }).fields, [preserved]);
});
