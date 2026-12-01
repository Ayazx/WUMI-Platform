/**
 * Real-time clinical prescribing safety evaluator (zero external dependencies).
 *
 * Evaluates a draft medication string against the patient's recorded allergies
 * (direct matches + clinical cross-reactivity classes) and active medications
 * (duplicate generic therapy detection).
 */

export type AllergySafetyMatch = {
  kind: "direct" | "cross_reactivity";
  recordedAllergy: string;
  drugClass: string | null;
  matchedTerm: string;
};

export type DuplicateTherapyMatch = {
  existingMedication: string;
  genericRoot: string;
};

export type PrescriptionSafetyEvaluation = {
  draftNormalized: string;
  allergyAlerts: AllergySafetyMatch[];
  duplicateAlerts: DuplicateTherapyMatch[];
};

type CrossReactivityRule = {
  className: string;
  allergyTriggers: readonly string[];
  drugMembers: readonly string[];
};

const CROSS_REACTIVITY_CLASSES: readonly CrossReactivityRule[] = [
  {
    className: "β-lactam / Penicillin",
    allergyTriggers: [
      "penicillin",
      "beta-lactam",
      "beta lactam",
      "β-lactam",
      "amoxicillin",
      "ampicillin",
      "augmentin",
      "co-amoxiclav",
      "piperacillin",
      "cloxacillin",
      "flucloxacillin",
    ],
    drugMembers: [
      "amoxicillin",
      "ampicillin",
      "augmentin",
      "co-amoxiclav",
      "amoxicillin/clavulanate",
      "penicillin",
      "piperacillin",
      "cloxacillin",
      "flucloxacillin",
    ],
  },
  {
    className: "Sulfa / Sulfonamide",
    allergyTriggers: [
      "sulfa",
      "sulfonamide",
      "sulfamethoxazole",
      "co-trimoxazole",
      "cotrimoxazole",
      "septran",
      "bactrim",
      "sulfasalazine",
    ],
    drugMembers: [
      "sulfamethoxazole",
      "co-trimoxazole",
      "cotrimoxazole",
      "septran",
      "bactrim",
      "sulfasalazine",
    ],
  },
  {
    className: "NSAID / Aspirin",
    allergyTriggers: [
      "nsaid",
      "aspirin",
      "acetylsalicylic",
      "ibuprofen",
      "naproxen",
      "diclofenac",
      "ketorolac",
      "mefenamic",
      "celecoxib",
    ],
    drugMembers: [
      "ibuprofen",
      "naproxen",
      "diclofenac",
      "ketorolac",
      "aspirin",
      "mefenamic",
      "celecoxib",
    ],
  },
  {
    className: "Cephalosporin",
    allergyTriggers: [
      "cephalosporin",
      "ceftriaxone",
      "cefixime",
      "cephalexin",
      "cefuroxime",
      "cephradine",
    ],
    drugMembers: [
      "ceftriaxone",
      "cefixime",
      "cephalexin",
      "cefuroxime",
      "cephradine",
    ],
  },
  {
    className: "Macrolide",
    allergyTriggers: [
      "macrolide",
      "azithromycin",
      "clarithromycin",
      "erythromycin",
    ],
    drugMembers: [
      "azithromycin",
      "clarithromycin",
      "erythromycin",
    ],
  },
];

const DOSAGE_OR_FORM_STOPWORDS = new Set([
  "tablet",
  "tablets",
  "tab",
  "capsule",
  "capsules",
  "cap",
  "syrup",
  "suspension",
  "injection",
  "vial",
  "cream",
  "ointment",
  "drops",
  "drop",
  "inhaler",
  "puff",
  "oral",
  "sodium",
  "potassium",
  "hydrochloride",
  "hcl",
  "sulfate",
  "sulphate",
  "phosphate",
  "acid",
  "extended",
  "release",
  "sr",
  "xr",
  "er",
  "mg",
  "mcg",
  "ml",
  "iu",
  "g",
]);

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9α-ωβ/+-\s]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Extracts normalized generic ingredient tokens from a medication name
 * (e.g., "Amoxicillin/clavulanate 625mg tablet" -> ["amoxicillin", "clavulanate"],
 * "Metformin 500mg tablet" -> ["metformin"]).
 */
export function extractGenericRoots(medicationName: string): string[] {
  const cleaned = normalizeText(medicationName).replace(/\//g, " ");
  const rawTokens = cleaned.split(/\s+/);
  const roots: string[] = [];

  for (const token of rawTokens) {
    if (!token) continue;
    // Strip trailing/leading dosage numbers like "500mg", "250", "10ml"
    if (/^\d+(?:\.\d+)?(?:mg|mcg|ml|g|iu|%)?$/.test(token)) continue;
    if (DOSAGE_OR_FORM_STOPWORDS.has(token)) continue;
    if (token.length < 4) continue;
    roots.push(token);
  }

  return roots;
}

function includesTerm(haystack: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[\\s/,-])${escaped}(?:$|[\\s/,-])`, "i").test(haystack);
}

/**
 * Evaluates a draft medication against recorded patient allergies and active medications.
 */
export function evaluatePrescriptionSafety(
  draftMedication: string,
  allergies: readonly string[],
  currentMedications: readonly string[],
): PrescriptionSafetyEvaluation {
  const draftNormalized = normalizeText(draftMedication);
  if (draftNormalized.length < 3) {
    return {
      draftNormalized,
      allergyAlerts: [],
      duplicateAlerts: [],
    };
  }

  const allergyAlerts: AllergySafetyMatch[] = [];
  const seenAllergyKeys = new Set<string>();

  for (const rawAllergy of allergies) {
    const allergyLabel = rawAllergy.trim();
    const allergyNorm = normalizeText(allergyLabel);
    if (allergyNorm.length < 3) continue;

    // 1. Direct match check (patient allergic to exact substance or primary token)
    const allergyRoots = extractGenericRoots(allergyLabel);
    const draftRoots = extractGenericRoots(draftMedication);
    const directTerm =
      includesTerm(draftNormalized, allergyNorm)
        ? allergyNorm
        : allergyRoots.find((ar) =>
            draftRoots.some((dr) => dr === ar || dr.startsWith(ar) || ar.startsWith(dr)),
          );

    if (directTerm) {
      const key = `direct:${allergyNorm}:${directTerm}`;
      if (!seenAllergyKeys.has(key)) {
        seenAllergyKeys.add(key);
        allergyAlerts.push({
          kind: "direct",
          recordedAllergy: allergyLabel,
          drugClass: null,
          matchedTerm: directTerm,
        });
      }
      continue;
    }

    // 2. Clinical cross-reactivity class check
    for (const rule of CROSS_REACTIVITY_CLASSES) {
      const allergyMatchesRule = rule.allergyTriggers.some((t) =>
        includesTerm(allergyNorm, t),
      );
      if (!allergyMatchesRule) continue;

      const matchedDrug = rule.drugMembers.find((member) =>
        includesTerm(draftNormalized, member),
      );
      if (!matchedDrug) continue;

      const key = `cross:${allergyNorm}:${rule.className}:${matchedDrug}`;
      if (!seenAllergyKeys.has(key)) {
        seenAllergyKeys.add(key);
        allergyAlerts.push({
          kind: "cross_reactivity",
          recordedAllergy: allergyLabel,
          drugClass: rule.className,
          matchedTerm: matchedDrug,
        });
      }
    }
  }

  // 3. Duplicate active therapy check (shared generic root prefix)
  const duplicateAlerts: DuplicateTherapyMatch[] = [];
  const draftRoots = extractGenericRoots(draftMedication);
  const seenDuplicateMeds = new Set<string>();

  if (draftRoots.length > 0) {
    const primaryDraftRoot = draftRoots[0];
    for (const rawCurrent of currentMedications) {
      const existingLabel = rawCurrent.trim();
      if (!existingLabel) continue;
      const existingKey = normalizeText(existingLabel);
      if (seenDuplicateMeds.has(existingKey)) continue;

      const existingRoots = extractGenericRoots(existingLabel);
      const matchedRoot = existingRoots.find(
        (er) =>
          er === primaryDraftRoot ||
          (er.length >= 5 &&
            primaryDraftRoot.length >= 5 &&
            (er.startsWith(primaryDraftRoot) || primaryDraftRoot.startsWith(er))),
      );

      if (matchedRoot) {
        seenDuplicateMeds.add(existingKey);
        duplicateAlerts.push({
          existingMedication: existingLabel,
          genericRoot: primaryDraftRoot,
        });
      }
    }
  }

  return {
    draftNormalized,
    allergyAlerts,
    duplicateAlerts,
  };
}
