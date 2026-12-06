// Wave 13 · Track 2 — health-history intake: client/server schema parity and validator behaviour.
// The JSON schema is defined once, in migration 20261207000262 (authz.intake_section_schema()); the
// web copy must match it exactly. The fixtures below were also run through authz.intake_validate()
// in Postgres and gave the same code and key path (see wave13-track2/VERIFICATION.md).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { INTAKE_SCHEMA, validateSection } from "../src/app/(patient)/patient/health-history/schema.ts";
import { SECTION_KEYS, fieldLabel, valueLabel } from "../src/app/(patient)/patient/health-history/labels.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS = process.env.WUMI_MIGRATIONS_DIR ?? resolve(ROOT, "../../../wumi-health/supabase/migrations");
const MIGRATION = resolve(MIGRATIONS, "20261207000262_patient_health_history_intake.sql");
const NOW = new Date("2026-12-06T12:00:00");

test("web schema is identical to the migration's authz.intake_section_schema()", () => {
  assert.ok(existsSync(MIGRATION), `migration not found at ${MIGRATION}; set WUMI_MIGRATIONS_DIR`);
  const sql = readFileSync(MIGRATION, "utf8");
  const m = /SELECT \$json\$([\s\S]*?)\$json\$::jsonb/.exec(sql);
  assert.ok(m, "schema block (SELECT $json$ … $json$::jsonb) not found");
  assert.deepEqual(JSON.parse(m[1]), INTAKE_SCHEMA);
});

test("sections are the 14 frozen keys in contract order (review is not a data section)", () => {
  assert.deepEqual(SECTION_KEYS, [
    "about_you", "emergency_contact", "allergies", "medications", "conditions", "procedures", "hospital_stays",
    "family_history", "lifestyle", "womens_health", "vaccinations", "access_needs", "care_preferences", "documents",
  ]);
});

test("every field and enum value has readable wording", () => {
  for (const spec of Object.values(INTAKE_SCHEMA)) {
    const groups = [spec.answers, spec.items?.fields ?? {}, ...Object.values(spec.items?.variants ?? {})];
    for (const fields of groups) {
      for (const [name, f] of Object.entries(fields)) {
        assert.doesNotMatch(fieldLabel(name), /_/, name);
        for (const v of f.values ?? []) assert.doesNotMatch(valueLabel(v), /_/, v);
      }
    }
  }
});

// fixtures:begin
const FIXTURES = [
  ["allergies", {"answers":{"status":"has_items"},"items":[{"category":"medication","display":"Penicillin","reaction":"rash","severity":"moderate"}]}, "ok"],
  ["allergies", {"answers":{"status":"has_items"},"items":[{"category":"food"}]}, ["uncoded_entry_requires_description","items[0].display"]],
  ["allergies", {"answers":{"status":"has_items"},"items":[{"category":"medication","code_system":"urn:wumi:allergen","code_code":"X1"}]}, ["invalid_section_payload","items[0].display"]],
  ["allergies", {"answers":{"status":"has_items"},"items":[{"category":"medication","display":"x","code_code":"X1"}]}, ["invalid_section_payload","items[0].code_code"]],
  ["allergies", {"answers":{"status":"none_known"},"items":[{"category":"food","display":"Peanut"}]}, ["invalid_section_payload","answers.status"]],
  ["allergies", {"answers":{"status":"unknown","foo":1}}, ["invalid_section_payload","answers.foo"]],
  ["allergies", {"answers":{}}, ["invalid_section_payload","answers.status"]],
  ["bogus", {"answers":{}}, ["invalid_section","$"]],
  ["medications", {"answers":{"status":"prefer_not_to_say"}}, "ok"],
  ["medications", {"answers":{"status":"has_items"},"items":[{"display":"Metformin 500","frequency":"twice_daily","started_year":2019,"adherence":"most_doses"}]}, "ok"],
  ["lifestyle", {"answers":{},"items":[{"item_key":"smokeless_tobacco","answer":"current","products":["naswar","gutka_mainpuri"],"frequency":"daily"},{"item_key":"alcohol","answer":"prefer_not_to_say"}]}, "ok"],
  ["lifestyle", {"answers":{},"items":[{"item_key":"shisha","answer":"never"},{"item_key":"shisha","answer":"current"}]}, ["invalid_section_payload","items[1].item_key"]],
  ["lifestyle", {"answers":{},"items":[{"item_key":"alcohol","answer":"current","products":["naswar"]}]}, ["invalid_section_payload","items[0].products"]],
  ["womens_health", {"answers":{"applicable":"yes"},"items":[{"item_key":"pregnancy_status","status":"unknown","value_code":"pregnant"}]}, ["invalid_section_payload","items[0].status"]],
  ["womens_health", {"answers":{"applicable":"no"},"items":[{"item_key":"menopause","status":"prefer_not_to_say"}]}, ["invalid_section_payload","answers.applicable"]],
  ["womens_health", {"answers":{"applicable":"yes"},"items":[{"item_key":"lmp","status":"answered","value_date":"2020-01-01"}]}, ["invalid_section_payload","items[0].value_date"]],
  ["vaccinations", {"answers":{"status":"has_items"},"items":[{"vaccine_key":"tetanus","date_precision":"day"}]}, ["invalid_section_payload","items[0].date_precision"]],
  ["vaccinations", {"answers":{"status":"has_items","hbv_doses":"3_or_more"},"items":[{"vaccine_key":"hepatitis_b","date_precision":"year","year":2015},{"vaccine_key":"covid_19","date_precision":"unknown"}]}, "ok"],
  ["vaccinations", {"answers":{"status":"has_items"},"items":[{"vaccine_key":"other","date_precision":"unknown"}]}, ["uncoded_entry_requires_description","items[0].display"]],
  ["vaccinations", {"answers":{"status":"has_items"},"items":[{"vaccine_key":"tetanus","date_precision":"day","administered_on":"2099-01-01"}]}, ["invalid_section_payload","items[0].administered_on"]],
  ["conditions", {"answers":{"status":"has_items"},"items":[{"condition_key":"diabetes","display":"Diabetes","treatment_completed":"yes"}]}, ["invalid_section_payload","items[0].treatment_completed"]],
  ["conditions", {"answers":{"status":"unknown","hepatitis_exposures":["none","none"]}}, ["invalid_section_payload","answers.hepatitis_exposures"]],
  ["conditions", {"answers":{"status":"has_items","tb_household_contact_2y":"unknown"},"items":[{"condition_key":"tuberculosis","display":"TB","clinical_status":"resolved","treatment_completed":"yes"}]}, "ok"],
  ["emergency_contact", {"answers":{"none":true,"name":"Ali Raza"}}, ["invalid_section_payload","answers.none"]],
  ["emergency_contact", {"answers":{"name":"Ali Raza"}}, ["invalid_section_payload","answers.phone"]],
  ["emergency_contact", {"answers":{"name":"Ali Raza","phone":"+92 300 1234567","relation":"sibling"}}, "ok"],
  ["about_you", {"answers":{},"extra":1}, ["invalid_section_payload","extra"]],
  ["care_preferences", {"answers":{},"items":[]}, ["invalid_section_payload","items"]],
  ["procedures", {"answers":{"status":"has_items"},"items":[{"id":"d2620000-0000-4000-8000-000000000001","display":"Appendix removed"},{"id":"d2620000-0000-4000-8000-000000000001","display":"Again"}]}, ["invalid_section_payload","items[1].id"]],
  ["procedures", {"answers":{"status":"has_items"},"items":[{"display":"Appendix removed","year":1800}]}, ["invalid_section_payload","items[0].year"]],
  ["about_you", {"answers":{"preferred_name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}}, ["invalid_section_payload","answers.preferred_name"]],
  ["family_history", {"answers":{"status":"has_items","parents_related":"first_cousin"},"items":[{"relationship":"mother","condition_key":"diabetes","display":"Diabetes","onset_age":45}]}, "ok"],
  ["documents", {"answers":{"uploaded_later":true},"complete":true}, "ok"],
];
// fixtures:end

for (const [section, payload, expected] of FIXTURES) {
  const name = expected === "ok" ? `${section}: accepts ${JSON.stringify(payload).slice(0, 70)}` : `${section}: ${expected[0]} at ${expected[1]}`;
  test(name, () => {
    const got = validateSection(section, payload, NOW);
    assert.deepEqual(got, expected === "ok" ? { ok: true } : { ok: false, code: expected[0], path: expected[1] });
  });
}
