// Diagnosis code systems offered by the visit's diagnosis picker, and the value format the picker's
// <select> uses. ICD-10 keeps the original "CODE|Display" value, so existing selections and the
// e2e selector stay the same; the other systems add a short suffix so identical codes stay apart.

export const ICD10_SYSTEM = "http://hl7.org/fhir/sid/icd-10";
export const ICD10CM_SYSTEM = "http://hl7.org/fhir/sid/icd-10-cm";
export const ICD11_SYSTEM = "http://id.who.int/icd/release/11/mms";

const SUFFIX_BY_SYSTEM = new Map([
  [ICD10CM_SYSTEM, "icd-10-cm"],
  [ICD11_SYSTEM, "icd-11"],
]);

const LABEL_BY_SYSTEM = new Map([
  [ICD10_SYSTEM, "ICD-10"],
  [ICD10CM_SYSTEM, "ICD-10-CM"],
  [ICD11_SYSTEM, "ICD-11"],
]);

/** Short human name for a system, e.g. "ICD-11". Unknown systems show their URI. */
export function diagnosisSystemLabel(system) {
  return LABEL_BY_SYSTEM.get(system) ?? system;
}

/** The <option> value for a diagnosis entry. Entries without a system are ICD-10. */
export function diagnosisOptionValue({ system = ICD10_SYSTEM, code, display }) {
  const suffix = SUFFIX_BY_SYSTEM.get(system);
  return suffix ? `${code}|${display}|${suffix}` : `${code}|${display}`;
}

/**
 * Reads a picker value back into { system, code, display }, or null when it is not a value this
 * picker produces. Values without a suffix are ICD-10, which covers every value written before this.
 */
export function parseDiagnosisOptionValue(value) {
  const [code, display, suffix, ...rest] = String(value ?? "").split("|");
  if (!code || !display || rest.length > 0) return null;
  if (suffix === undefined) return { system: ICD10_SYSTEM, code, display };
  const system = [...SUFFIX_BY_SYSTEM].find(([, known]) => known === suffix)?.[0];
  return system ? { system, code, display } : null;
}
