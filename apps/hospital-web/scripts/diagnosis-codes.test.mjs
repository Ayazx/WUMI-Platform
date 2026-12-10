import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ICD10_SYSTEM,
  ICD10CM_SYSTEM,
  ICD11_SYSTEM,
  diagnosisOptionValue,
  diagnosisSystemLabel,
  parseDiagnosisOptionValue,
} from "../src/lib/diagnosis-codes.mjs";

test("ICD-10 values keep the original CODE|Display form the visit editor and e2e tests use", () => {
  assert.equal(
    diagnosisOptionValue({ code: "J06.9", display: "Acute upper respiratory infection" }),
    "J06.9|Acute upper respiratory infection",
  );
  assert.deepEqual(parseDiagnosisOptionValue("J06.9|Acute upper respiratory infection"), {
    system: ICD10_SYSTEM,
    code: "J06.9",
    display: "Acute upper respiratory infection",
  });
});

test("ICD-10-CM and ICD-11 values round-trip and stay distinct from the same code in ICD-10", () => {
  const cm = { system: ICD10CM_SYSTEM, code: "A90", display: "Dengue fever" };
  const w11 = { system: ICD11_SYSTEM, code: "1D20", display: "Dengue without warning signs" };
  assert.equal(diagnosisOptionValue(cm), "A90|Dengue fever|icd-10-cm");
  assert.equal(diagnosisOptionValue(w11), "1D20|Dengue without warning signs|icd-11");
  assert.deepEqual(parseDiagnosisOptionValue(diagnosisOptionValue(cm)), cm);
  assert.deepEqual(parseDiagnosisOptionValue(diagnosisOptionValue(w11)), w11);
  assert.notEqual(
    diagnosisOptionValue({ system: ICD10_SYSTEM, code: "A90", display: "Dengue fever" }),
    diagnosisOptionValue(cm),
  );
});

test("values this picker does not produce are rejected, not guessed", () => {
  assert.equal(parseDiagnosisOptionValue(""), null);
  assert.equal(parseDiagnosisOptionValue(null), null);
  assert.equal(parseDiagnosisOptionValue("J06.9"), null);
  assert.equal(parseDiagnosisOptionValue("J06.9|Cough|snomed"), null);
  assert.equal(parseDiagnosisOptionValue("J06.9|Cough|icd-11|extra"), null);
});

test("system labels", () => {
  assert.equal(diagnosisSystemLabel(ICD10_SYSTEM), "ICD-10");
  assert.equal(diagnosisSystemLabel(ICD10CM_SYSTEM), "ICD-10-CM");
  assert.equal(diagnosisSystemLabel(ICD11_SYSTEM), "ICD-11");
});
