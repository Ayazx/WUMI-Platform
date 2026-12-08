// Medical profile: the patient's saved intake answers read back in plain words.
import assert from "node:assert/strict";
import test from "node:test";
import { describeItem, describeSection, detailText, intakeHighlights } from "../src/app/(patient)/patient/health-history/summary.ts";

const section = (key, status, payload = {}, locked_items = []) => ({ key, status, version: 1, updated_at: null, payload, locked_items });

test("items read as a name plus details, with enum values in plain words and free text untouched", () => {
  assert.deepEqual(
    describeItem("allergies", { id: "x", code_system: "urn:wumi:allergen", code_code: "PEN", display: "Penicillin", category: "medication", reaction: "anaphylaxis", note: "as_a child" }),
    { title: "Penicillin", details: [
      { label: "Type", value: "Medication" },
      { label: "What happened", value: "Severe reaction (anaphylaxis)" },
      { label: "Anything else", value: "as_a child" },
    ] },
  );
  assert.equal(describeItem("conditions", { condition_key: "diabetes", controlled: "yes" }).title, "Diabetes (high blood sugar)");
  assert.equal(describeItem("conditions", { condition_key: "other", display: "Migraine" }).title, "Migraine");
  assert.deepEqual(describeItem("conditions", { condition_key: "other", display: "Migraine" }).details, []);
  assert.deepEqual(describeItem("conditions", { condition_key: "diabetes", display: "Type 2 diabetes", controlled: "yes" }),
    { title: "Type 2 diabetes", details: [{ label: "Is it under control?", value: "Yes" }] });
  assert.equal(detailText(describeItem("medications", { display: "Metformin", strength: "500 mg", adherence: "every_dose" }).details),
    "Strength: 500 mg · How often do you take it as advised? Every dose");
  assert.equal(describeItem("family_history", { relationship: "mother", condition_key: "hypertension" }).title, "Mother · High blood pressure (hypertension)");
});

test("keyed items (lifestyle) use the key as title and include variant fields", () => {
  assert.deepEqual(describeItem("lifestyle", { item_key: "smokeless_tobacco", answer: "current", products: ["naswar", "chhalia_areca"] }), {
    title: "Naswar, paan, gutka or chhalia",
    details: [{ label: "Your answer", value: "Yes, now" }, { label: "Which products", value: "Naswar, Chhalia (areca nut)" }],
  });
});

test("section answers drop the 'I'll list them' status and the unticked no-contact box", () => {
  const s = describeSection("allergies", section("allergies", "completed", { answers: { status: "has_items" }, items: [{ display: "Dust", category: "environment" }] }));
  assert.deepEqual(s.answers, []);
  assert.equal(s.items[0].title, "Dust");
  const ec = describeSection("emergency_contact", section("emergency_contact", "completed", { answers: { none: false, name: "Sara", relation: "spouse" } }));
  assert.deepEqual(ec.answers, [{ label: "Full name", value: "Sara" }, { label: "Their relation to you", value: "Spouse" }]);
  assert.equal(describeSection("about_you", undefined).statusLabel, "Not started");
});

test("highlights: names, plain status, skipped, protected conditions, not answered", () => {
  const intake = { patient_id: "p", mode: null, submitted_at: null, share_with_future_providers: null, sections: [
    section("allergies", "completed", { answers: { status: "none_known" } }),
    section("medications", "in_progress", { answers: { status: "has_items" }, items: [{ display: "Metformin" }, { display: "Amlodipine" }] }),
    section("conditions", "completed", { answers: { status: "has_items", protect: true }, items: [{ condition_key: "mental_health" }] }),
  ] };
  assert.deepEqual(intakeHighlights(intake).map((h) => h.text), ["None that I know of", "Metformin, Amlodipine", "Protected in your Vault"]);
  const fresh = { ...intake, sections: [section("allergies", "skipped"), section("conditions", "not_started")] };
  assert.deepEqual(intakeHighlights(fresh).map((h) => h.text), ["Skipped", null, null]);
});

test("read-back keeps the form's order although jsonb re-sorts keys and rows", () => {
  // jsonb returns shorter keys first: "activity" before "answer".
  assert.deepEqual(describeItem("lifestyle", { activity: "moderate", answer: "current", item_key: "physical_activity" }).details.map((d) => d.label)[0], "Your answer");
  const s = describeSection("lifestyle", section("lifestyle", "completed", { answers: {}, items: [
    { item_key: "sleep", answer: "unknown" }, { item_key: "tobacco_smoked", answer: "never" },
  ] }));
  assert.deepEqual(s.items.map((i) => i.title), ["Cigarettes or bidi", "Sleep"]);
});
