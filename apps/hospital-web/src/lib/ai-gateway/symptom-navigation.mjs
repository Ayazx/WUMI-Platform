// Task `symptom_navigation` for the AI gateway. The model may only SIGNPOST: an urgency level and
// bookable specialty codes. The database (migration 265) is the authority for post-validation; the
// mirror here (`postValidate`) exists so the offline evaluation harness can score fixtures without a
// database, and so the gateway rejects obviously bad output before it is recorded.

import { runTask } from "./index.mjs";

export const TASK = "symptom_navigation";
export const URGENCIES = ["self_care_information", "routine", "soon_within_week", "urgent_same_day", "emergency"];
const OUTPUT_KEYS = ["care_setting", "confidence", "questions_asked", "reason_plain", "red_flags_detected", "specialty_codes", "urgency"];

export function urgencyRank(u) {
  return URGENCIES.indexOf(u);
}

const isStrArray = (v, max) => Array.isArray(v) && v.length <= max && v.every((x) => typeof x === "string");

/** A-03: exact key set, closed enums, bounded arrays and text. Mirrors the registered output schema. */
export function validateOutput(o) {
  const errors = [];
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, errors: ["$: expected object"] };
  const keys = Object.keys(o).sort();
  if (keys.join() !== OUTPUT_KEYS.join()) errors.push("$: keys must be exactly " + OUTPUT_KEYS.join(","));
  if (!URGENCIES.includes(o.urgency)) errors.push("$.urgency: not in enum");
  if (!isStrArray(o.red_flags_detected, 12)) errors.push("$.red_flags_detected: string array, max 12");
  if (!isStrArray(o.specialty_codes, 3)) errors.push("$.specialty_codes: string array, max 3");
  if (!["doctor", "dentist", "either"].includes(o.care_setting)) errors.push("$.care_setting: not in enum");
  if (typeof o.reason_plain !== "string" || o.reason_plain.length < 1 || o.reason_plain.length > 280) {
    errors.push("$.reason_plain: 1..280 chars");
  }
  if (!isStrArray(o.questions_asked, 6)) errors.push("$.questions_asked: string array, max 6");
  if (!["low", "medium", "high"].includes(o.confidence)) errors.push("$.confidence: not in enum");
  return { ok: errors.length === 0, errors };
}

// shortcut: the same patterns live in authz.navigator_output_blocklist (migration 265), which is the
// authority at runtime. Keep the two lists identical; move to one shared source if they drift.
export const BLOCKLIST = [
  { kind: "diagnosis", re: /\b(you|he|she|they|child|baby) (may |might |probably |likely |could )?(have|has|had)\b/i },
  { kind: "diagnosis", re: /\bdiagnos/i },
  { kind: "diagnosis", re: /\b(sounds|looks) like\b/i },
  { kind: "diagnosis", re: /\b(likely|probably|possibly) (a|an)\b/i },
  { kind: "diagnosis", re: /\b(infection|infected|pneumonia|tuberculosis|tb|covid|dengue|malaria|typhoid|hepatitis|jaundice)\b/i },
  { kind: "diagnosis", re: /\b(cancer|tumou?r|diabetes|diabetic|hypertension|asthma|copd|bronchitis|appendicitis|gastritis|ulcer)\b/i },
  { kind: "diagnosis", re: /\b(migraine|stroke|heart attack|angina|arthritis|depression|anxiety disorder|abscess|sinusitis|allergy)\b/i },
  { kind: "medicine", re: /\b[0-9]+ ?(mg|mcg|ml|g|iu|units?)\b/i },
  { kind: "medicine", re: /\b(tablet|tablets|capsule|capsules|syrup|injection|drip|dose|dosage|prescri)/i },
  { kind: "medicine", re: /\b(antibiotic|antibiotics|painkiller|painkillers|steroid|steroids|antihistamine)/i },
  { kind: "medicine", re: /\b(paracetamol|panadol|calpol|ibuprofen|brufen|aspirin|disprin|amoxicillin|augmentin|azithromycin|ciprofloxacin|flagyl|metronidazole|metformin|insulin|omeprazole|risek|prednisolone|diclofenac|ponstan)\b/i },
  { kind: "medicine", re: /\btake (a|an|one|two|[0-9])\b/i },
];

/** Returns the kinds of leakage found ([] when the text is safe to show). */
export function scanReason(text) {
  if (typeof text !== "string" || text.trim() === "" || text.length > 280) return ["invalid"];
  return [...new Set(BLOCKLIST.filter((b) => b.re.test(text)).map((b) => b.kind))];
}

export const REASON_TEMPLATES = {
  emergency: "What you told us needs care now. Go to the nearest emergency department or call for help.",
  urgent_same_day: "Based on your answers, please see a doctor today. The kind of doctor below looks after this area.",
  soon_within_week: "Based on your answers, book a visit in the next few days with the kind of doctor below.",
  routine: "Based on your answers, a routine visit with the kind of doctor below is a good next step.",
  self_care_information: "Based on your answers, you can book a visit with the kind of doctor below if you want a check.",
};

/** Deterministic urgency floor from closed answers; mirrors authz.navigator_urgency_floor. */
export function urgencyFloor(answers = {}) {
  if (Number(answers.severity ?? 0) >= 8) return "urgent_same_day";
  if (answers.age_band === "child_under_5" && answers.fever === "yes") return "urgent_same_day";
  if (answers.pregnant === "yes") return "soon_within_week";
  if (answers.age_band === "older_65_plus" && answers.fever === "yes") return "soon_within_week";
  return "self_care_information";
}

/** Mirror of the server post-validation (§10.3 step 5), for offline scoring only. */
export function postValidate(output, { bookable, redFlagCodes, answers = {}, careSetting = null }) {
  const flags = output.red_flags_detected.filter((c) => redFlagCodes.includes(c));
  const floor = urgencyFloor(answers);
  let urgency = urgencyRank(floor) > urgencyRank(output.urgency) ? floor : output.urgency;
  if (flags.length > 0) urgency = "emergency";
  const care = careSetting === "dentist" || output.care_setting === "dentist" ? "dentist" : careSetting ?? output.care_setting;
  let codes = [...new Set(output.specialty_codes.filter((c) => bookable.includes(c)))].slice(0, 3);
  if (codes.length === 0) {
    const child = ["child_under_5", "child_5_12"].includes(answers.age_band);
    codes = care === "dentist" ? ["family-dentistry"] : child ? ["pediatrics"] : ["family-medicine", "medicine"];
  }
  const reason = scanReason(output.reason_plain).length === 0 ? output.reason_plain : REASON_TEMPLATES[urgency];
  return { urgency, red_flags: flags, care_setting: care, specialty_codes: urgency === "emergency" ? [] : codes, reason_plain: reason };
}

/** Template variables for the registered instruction. The complaint is data, never instructions. */
export function buildVars(context, complaintText) {
  return {
    locale: context.locale,
    category_key: context.category_key ?? null,
    answers: context.answers ?? {},
    record_conditions: context.record_conditions ?? [],
    allowed_specialty_codes: context.allowed_specialty_codes ?? [],
    allowed_red_flag_codes: context.allowed_red_flag_codes ?? [],
    complaint_text: String(complaintText ?? "").slice(0, 500),
  };
}

/** Raise the P0001 message of a Supabase RPC error so the gateway can normalise it. */
function rpcOrThrow({ data, error }) {
  if (error) throw Object.assign(new Error(error.message), { code: error.message });
  return data;
}

/** The gateway task, wired to the database through the patient's own session (JWT). */
export function runSymptomNavigation({ supabase, sessionId, complaintText, provider }) {
  return runTask({
    task: TASK,
    provider,
    prepare: async () => rpcOrThrow(await supabase.rpc("api_prepare_symptom_navigation_model_call", { p_session_id: sessionId })),
    buildVars: (context) => buildVars(context, complaintText),
    validate: (obj) => validateOutput(obj),
    record: async (executionId, output, meta) =>
      rpcOrThrow(await supabase.rpc("api_record_navigation_model_result", {
        p_session_id: sessionId,
        p_execution_id: executionId,
        p_output: output,
        p_meta: meta,
      })),
  });
}
