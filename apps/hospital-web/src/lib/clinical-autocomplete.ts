/**
 * Specialty Clinical Autocompletion Engine & Local Vocabulary Packs (A06, CL09).
 *
 * Clinical safety invariants:
 * - Suggestions only appear when the clinician types >= 2 non-qualifier prefix chars.
 * - Denied qualifiers ("denies ...", "no ...", "without ...") and laterality
 *   ("left", "right", "bilateral", "midline") are preserved verbatim.
 * - Never auto-inserts text; callers must apply `completion` only on explicit acceptance.
 */

export const CLINICAL_SPECIALTIES = [
  "general_practice",
  "pediatrics",
  "dental",
  "obgyn",
  "internal_medicine",
] as const;

export type ClinicalSpecialty = (typeof CLINICAL_SPECIALTIES)[number];

export const SPECIALTY_LABELS: Record<ClinicalSpecialty, string> = {
  general_practice: "General practice",
  pediatrics: "Pediatrics",
  dental: "Dental",
  obgyn: "OB/GYN",
  internal_medicine: "Internal medicine",
};

export const CLINICAL_FIELD_KEYS = [
  "chiefComplaint",
  "examFindings",
  "advice",
  "returnPrecautions",
  "followUp",
] as const;

export type ClinicalFieldKey = (typeof CLINICAL_FIELD_KEYS)[number];

export const VOCABULARY_VERSION = "2026.12";

export type VocabularyEntry = {
  specialty: ClinicalSpecialty;
  fieldKey: ClinicalFieldKey;
  phrase: string;
  codeSystem?: string;
  codeValue?: string;
  vocabularyVersion: string;
  facilityOverride?: boolean;
};

export type AutocompleteSuggestion = {
  phrase: string;
  completion: string;
  specialty: ClinicalSpecialty;
  fieldKey: ClinicalFieldKey;
  codeSystem?: string;
  codeValue?: string;
  vocabularyVersion: string;
  facilityOverride: boolean;
};

export const CLINICAL_VOCABULARY_PACK: readonly VocabularyEntry[] = [
  // General Practice
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Fever with body aches for 3 days", codeSystem: "SNOMED-CT", codeValue: "386661006", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Acute upper respiratory tract symptoms with cough", codeSystem: "ICD-10", codeValue: "J06.9", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Suspected dengue fever with retro-orbital pain", codeSystem: "ICD-10", codeValue: "A97.0", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Persistent fever with abdominal discomfort (suspected enteric fever)", codeSystem: "ICD-10", codeValue: "A01.0", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Routine hypertension and blood pressure follow-up", codeSystem: "ICD-10", codeValue: "I10", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "Type 2 diabetes glycemic control review", codeSystem: "ICD-10", codeValue: "E11.9", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "chest pain", codeSystem: "SNOMED-CT", codeValue: "29857009", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "chiefComplaint", phrase: "fever", codeSystem: "SNOMED-CT", codeValue: "386661006", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "Chest clear to auscultation bilaterally, no wheeze or crepitations", codeSystem: "WUMI-LOCAL", codeValue: "GP-EX-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "Oropharynx mildly erythematous without tonsillar exudates", codeSystem: "WUMI-LOCAL", codeValue: "GP-EX-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "Abdomen soft, non-tender, no organomegaly or guarding", codeSystem: "WUMI-LOCAL", codeValue: "GP-EX-03", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "Tourniquet test negative, no petechiae or mucosal bleeding", codeSystem: "WUMI-LOCAL", codeValue: "GP-EX-04", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "wheeze", codeSystem: "SNOMED-CT", codeValue: "56018004", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "examFindings", phrase: "crepitations", codeSystem: "SNOMED-CT", codeValue: "48409008", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "advice", phrase: "Maintain oral hydration with ORS and clear fluids; avoid NSAIDs/aspirin until dengue excluded", codeSystem: "WUMI-LOCAL", codeValue: "GP-ADV-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "advice", phrase: "Complete full prescribed antibiotic course and review blood culture/CBC results", codeSystem: "WUMI-LOCAL", codeValue: "GP-ADV-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "advice", phrase: "Home blood pressure log morning and evening; low-sodium diet counseling", codeSystem: "WUMI-LOCAL", codeValue: "GP-ADV-03", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "returnPrecautions", phrase: "Return immediately for persistent vomiting, severe abdominal pain, mucosal bleeding, or lethargy", codeSystem: "WUMI-LOCAL", codeValue: "GP-RP-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "returnPrecautions", phrase: "Seek urgent ED care for chest pain, shortness of breath, high unremitting fever, or confusion", codeSystem: "WUMI-LOCAL", codeValue: "GP-RP-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "followUp", phrase: "Review in 48 hours with repeat CBC and platelet count", codeSystem: "WUMI-LOCAL", codeValue: "GP-FU-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "general_practice", fieldKey: "followUp", phrase: "Follow up in 4 weeks with HbA1c and home BP log", codeSystem: "WUMI-LOCAL", codeValue: "GP-FU-02", vocabularyVersion: VOCABULARY_VERSION },

  // Pediatrics
  { specialty: "pediatrics", fieldKey: "chiefComplaint", phrase: "Acute watery diarrhea with mild dehydration", codeSystem: "ICD-10", codeValue: "A09", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "chiefComplaint", phrase: "Cough and rapid breathing in child", codeSystem: "SNOMED-CT", codeValue: "49727002", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "chiefComplaint", phrase: "Fever with rash and reduced oral intake", codeSystem: "SNOMED-CT", codeValue: "386661006", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "examFindings", phrase: "Child alert, active, capillary refill < 2 seconds, moist mucous membranes", codeSystem: "WUMI-LOCAL", codeValue: "PED-EX-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "examFindings", phrase: "No lower chest wall indrawing, no stridor at rest, SpO2 >= 95% on room air", codeSystem: "WUMI-LOCAL", codeValue: "PED-EX-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "examFindings", phrase: "Tympanic membranes pearly grey bilaterally with intact light reflex", codeSystem: "WUMI-LOCAL", codeValue: "PED-EX-03", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "advice", phrase: "Give weight-based low-osmolarity ORS after each loose stool and continue breastfeeding/feeding", codeSystem: "WUMI-LOCAL", codeValue: "PED-ADV-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "advice", phrase: "Weight-based paracetamol dosing explained to caregiver; avoid honey under 1 year", codeSystem: "WUMI-LOCAL", codeValue: "PED-ADV-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "returnPrecautions", phrase: "Return urgently if unable to drink, sunken eyes, no wet diaper > 6 hours, fast breathing, or seizures", codeSystem: "WUMI-LOCAL", codeValue: "PED-RP-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "pediatrics", fieldKey: "followUp", phrase: "Reassess hydration and weight in 24–48 hours or sooner if worsening", codeSystem: "WUMI-LOCAL", codeValue: "PED-FU-01", vocabularyVersion: VOCABULARY_VERSION },

  // Dental
  { specialty: "dental", fieldKey: "chiefComplaint", phrase: "Localized toothache aggravated by cold and sweet stimuli", codeSystem: "ICD-10", codeValue: "K02.9", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "chiefComplaint", phrase: "Gingival swelling and tenderness around posterior molar", codeSystem: "ICD-10", codeValue: "K05.2", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "chiefComplaint", phrase: "Post-extraction follow-up and socket healing check", codeSystem: "WUMI-LOCAL", codeValue: "DEN-CC-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "examFindings", phrase: "Deep occlusal carious lesion without periapical sinus tract; percussion negative", codeSystem: "WUMI-LOCAL", codeValue: "DEN-EX-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "examFindings", phrase: "Extraction socket clean with intact clot, no dry socket or purulent discharge", codeSystem: "WUMI-LOCAL", codeValue: "DEN-EX-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "advice", phrase: "Bite gently on sterile gauze for 30 minutes; soft cool diet for 24 hours; avoid straws and smoking", codeSystem: "WUMI-LOCAL", codeValue: "DEN-ADV-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "advice", phrase: "Warm saline rinses starting 24 hours post-extraction and gentle brushing away from surgical site", codeSystem: "WUMI-LOCAL", codeValue: "DEN-ADV-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "returnPrecautions", phrase: "Return promptly for uncontrolled bleeding, worsening facial swelling, trismus, fever, or throbbing pain after day 2", codeSystem: "WUMI-LOCAL", codeValue: "DEN-RP-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "dental", fieldKey: "followUp", phrase: "Return in 7 days for suture removal / staged restorative fitting", codeSystem: "WUMI-LOCAL", codeValue: "DEN-FU-01", vocabularyVersion: VOCABULARY_VERSION },

  // OB/GYN
  { specialty: "obgyn", fieldKey: "chiefComplaint", phrase: "Routine antenatal checkup and fetal movement review", codeSystem: "ICD-10", codeValue: "Z34.9", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "chiefComplaint", phrase: "Iron-deficiency anemia review in pregnancy", codeSystem: "ICD-10", codeValue: "O99.0", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "examFindings", phrase: "Fundal height consistent with gestational age; fetal heart rate regular", codeSystem: "WUMI-LOCAL", codeValue: "OB-EX-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "examFindings", phrase: "Normotensive, no pedal edema, urine dipstick negative for protein", codeSystem: "WUMI-LOCAL", codeValue: "OB-EX-02", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "advice", phrase: "Continue daily prenatal iron/folic acid and calcium separated by 2 hours; monitor daily fetal kicks", codeSystem: "WUMI-LOCAL", codeValue: "OB-ADV-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "returnPrecautions", phrase: "Go to labor triage immediately for vaginal bleeding, fluid leak, reduced fetal movements, severe headache, or visual changes", codeSystem: "WUMI-LOCAL", codeValue: "OB-RP-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "obgyn", fieldKey: "followUp", phrase: "Antenatal review in 2 weeks with CBC and BP check", codeSystem: "WUMI-LOCAL", codeValue: "OB-FU-01", vocabularyVersion: VOCABULARY_VERSION },

  // Internal Medicine
  { specialty: "internal_medicine", fieldKey: "chiefComplaint", phrase: "Exertional dyspnea and bilateral ankle edema review", codeSystem: "ICD-10", codeValue: "I50.9", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "internal_medicine", fieldKey: "chiefComplaint", phrase: "Chronic kidney disease stage 3 renal panel and medication review", codeSystem: "ICD-10", codeValue: "N18.3", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "internal_medicine", fieldKey: "examFindings", phrase: "JVP not elevated, bibasilar air entry equal, trace bilateral pitting pedal edema", codeSystem: "WUMI-LOCAL", codeValue: "IM-EX-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "internal_medicine", fieldKey: "advice", phrase: "Daily morning weight log, fluid/sodium restriction counseling, and sick-day medication rules", codeSystem: "WUMI-LOCAL", codeValue: "IM-ADV-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "internal_medicine", fieldKey: "returnPrecautions", phrase: "Seek urgent evaluation for weight gain > 2 kg in 48 hours, orthopnea, chest pain, or syncope", codeSystem: "WUMI-LOCAL", codeValue: "IM-RP-01", vocabularyVersion: VOCABULARY_VERSION },
  { specialty: "internal_medicine", fieldKey: "followUp", phrase: "Review in 2 weeks with serum creatinine, electrolytes, and weight chart", codeSystem: "WUMI-LOCAL", codeValue: "IM-FU-01", vocabularyVersion: VOCABULARY_VERSION },
];

const LEADING_QUALIFIER_RE =
  /^((?:(?:denies|denied|no|without|negative\s+for|absent|left|right|bilateral|midline|unilateral)\s+)+)(.*)$/i;

export function specialtyForVisitTemplate(template: string): ClinicalSpecialty {
  switch (template) {
    case "pediatric":
      return "pediatrics";
    case "dental-focused":
      return "dental";
    default:
      return "general_practice";
  }
}

export function extractLeadingQualifiers(clause: string): {
  qualifiers: string;
  remainder: string;
} {
  const match = LEADING_QUALIFIER_RE.exec(clause);
  if (!match) {
    return { qualifiers: "", remainder: clause };
  }
  return {
    qualifiers: match[1] ?? "",
    remainder: match[2] ?? "",
  };
}

export function suggestClinicalPhrases({
  input,
  specialty,
  fieldKey,
  customEntries = [],
  maxResults = 12,
}: {
  input: string;
  specialty: ClinicalSpecialty;
  fieldKey: ClinicalFieldKey;
  customEntries?: readonly VocabularyEntry[];
  maxResults?: number;
}): AutocompleteSuggestion[] {
  if (!input || /\s$/.test(input)) {
    return [];
  }

  const lastBoundary = Math.max(
    input.lastIndexOf(","),
    input.lastIndexOf(";"),
    input.lastIndexOf("\n"),
  );
  const beforeClause = lastBoundary >= 0 ? input.slice(0, lastBoundary + 1) : "";
  const rawClause = lastBoundary >= 0 ? input.slice(lastBoundary + 1) : input;
  const leadingSpaceMatch = /^(\s*)(.*)$/.exec(rawClause);
  const leadingSpace = leadingSpaceMatch?.[1] ?? "";
  const trimmedClause = leadingSpaceMatch?.[2] ?? "";

  const { qualifiers, remainder } = extractLeadingQualifiers(trimmedClause);
  const query = remainder.trim().toLowerCase();

  // Clinical safety rule: never suggest on < 2 non-qualifier characters.
  if (query.length < 2) {
    return [];
  }

  const pool = [...customEntries, ...CLINICAL_VOCABULARY_PACK].filter(
    // Specialty packs are small: general-practice phrases follow the pack's own as a fallback.
    (entry) => (entry.specialty === specialty || entry.specialty === "general_practice") && entry.fieldKey === fieldKey,
  );

  const seen = new Set<string>();
  const matches: Array<{
    entry: VocabularyEntry;
    exactPrefix: boolean;
  }> = [];

  for (const entry of pool) {
    const normalized = entry.phrase.toLowerCase();
    if (seen.has(normalized)) continue;
    if (normalized === query) continue;
    if (!normalized.includes(query)) continue;
    seen.add(normalized);
    matches.push({
      entry,
      exactPrefix: normalized.startsWith(query),
    });
  }

  matches.sort((a, b) => {
    const aOwn = a.entry.specialty === specialty;
    if (aOwn !== (b.entry.specialty === specialty)) return aOwn ? -1 : 1;
    if (a.exactPrefix !== b.exactPrefix) return a.exactPrefix ? -1 : 1;
    const aOverride = Boolean(a.entry.facilityOverride);
    const bOverride = Boolean(b.entry.facilityOverride);
    if (aOverride !== bOverride) return aOverride ? -1 : 1;
    return a.entry.phrase.localeCompare(b.entry.phrase);
  });

  const limit = Math.max(1, Math.min(12, maxResults));
  return matches.slice(0, limit).map(({ entry }) => ({
    phrase: entry.phrase,
    completion: `${beforeClause}${leadingSpace}${qualifiers}${entry.phrase}`,
    specialty: entry.specialty,
    fieldKey: entry.fieldKey,
    codeSystem: entry.codeSystem,
    codeValue: entry.codeValue,
    vocabularyVersion: entry.vocabularyVersion,
    facilityOverride: Boolean(entry.facilityOverride),
  }));
}
