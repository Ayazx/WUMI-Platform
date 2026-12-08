import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extractLeadingQualifiers,
  specialtyForVisitTemplate,
  suggestClinicalPhrases,
} from "../src/lib/clinical-autocomplete.ts";

test("clinical autocomplete never suggests on < 2 characters or trailing whitespace", () => {
  assert.deepEqual(
    suggestClinicalPhrases({
      input: "f",
      specialty: "general_practice",
      fieldKey: "chiefComplaint",
    }),
    [],
  );
  assert.deepEqual(
    suggestClinicalPhrases({
      input: "denies c",
      specialty: "general_practice",
      fieldKey: "chiefComplaint",
    }),
    [],
  );
  assert.deepEqual(
    suggestClinicalPhrases({
      input: "Fever ",
      specialty: "general_practice",
      fieldKey: "chiefComplaint",
    }),
    [],
  );
});

test("denied and laterality qualifiers are preserved verbatim on completion (A06)", () => {
  const denied = suggestClinicalPhrases({
    input: "denies chest pai",
    specialty: "general_practice",
    fieldKey: "chiefComplaint",
  });
  assert.ok(denied.length >= 1);
  assert.equal(denied[0].completion, "denies chest pain");

  const deniedFever = suggestClinicalPhrases({
    input: "no fev",
    specialty: "general_practice",
    fieldKey: "chiefComplaint",
  });
  assert.ok(deniedFever.some((s) => s.completion === "no fever"));

  const laterality = suggestClinicalPhrases({
    input: "left base, no whe",
    specialty: "general_practice",
    fieldKey: "examFindings",
  });
  assert.equal(laterality[0].completion, "left base, no wheeze");

  const bilateral = suggestClinicalPhrases({
    input: "bilateral crep",
    specialty: "general_practice",
    fieldKey: "examFindings",
  });
  assert.equal(bilateral[0].completion, "bilateral crepitations");

  assert.deepEqual(extractLeadingQualifiers("without bilateral whe"), {
    qualifiers: "without bilateral ",
    remainder: "whe",
  });
});

test("specialty packs scope suggestions accurately and prioritize facility overrides", () => {
  const peds = suggestClinicalPhrases({
    input: "ORS",
    specialty: "pediatrics",
    fieldKey: "advice",
  });
  assert.ok(peds.length >= 1);
  assert.match(peds[0].phrase, /ORS/i);

  const dental = suggestClinicalPhrases({
    input: "bleeding",
    specialty: "dental",
    fieldKey: "returnPrecautions",
  });
  assert.ok(dental.length >= 1);
  assert.match(dental[0].phrase, /bleeding/i);

  const obgyn = suggestClinicalPhrases({
    input: "fetal",
    specialty: "obgyn",
    fieldKey: "returnPrecautions",
  });
  assert.ok(obgyn.length >= 1);

  const withOverride = suggestClinicalPhrases({
    input: "fev",
    specialty: "general_practice",
    fieldKey: "chiefComplaint",
    customEntries: [
      {
        specialty: "general_practice",
        fieldKey: "chiefComplaint",
        phrase: "Fever — clinic approved dengue pathway",
        vocabularyVersion: "2026.12",
        facilityOverride: true,
      },
    ],
  });
  assert.equal(withOverride[0].facilityOverride, true);
  assert.equal(withOverride[0].phrase, "Fever — clinic approved dengue pathway");
  assert.equal(specialtyForVisitTemplate("pediatric"), "pediatrics");
  assert.equal(specialtyForVisitTemplate("dental-focused"), "dental");
  assert.equal(specialtyForVisitTemplate("acute-gp"), "general_practice");
});

test("specialty packs fall back to general-practice phrases after their own", () => {
  const peds = suggestClinicalPhrases({ input: "left whee", specialty: "pediatrics", fieldKey: "examFindings" });
  assert.ok(peds.some((s) => s.completion === "left wheeze"));
  const own = suggestClinicalPhrases({ input: "ORS", specialty: "pediatrics", fieldKey: "advice" });
  assert.equal(own[0].specialty, "pediatrics");
});
