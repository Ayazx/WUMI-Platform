export const visitTemplates = [
  { id: "acute-gp", label: "Acute primary care", prompt: "Ask about the onset, course, impact and symptoms relevant to this concern." },
  { id: "chronic-followup", label: "Chronic follow-up", prompt: "Review interval change, medicines, outside results and the patient's goals." },
  { id: "pediatric", label: "Pediatric visit", prompt: "Distinguish the child's account from the caregiver's account. Review relevant development and function." },
  { id: "telehealth", label: "Telehealth", prompt: "Confirm the patient's location and callback arrangement. Record only what was observed using this modality." },
  { id: "dental-focused", label: "Dental focused visit", prompt: "Record concerns and relevant history here. Use the dental workspace to confirm tooth, surface and treatment findings." },
] as const;

export type VisitTemplate = (typeof visitTemplates)[number]["id"];
type Option = { value: string; label: string };
type Field = {
  key: string;
  label: string;
  mode?: "text" | "date" | "options" | "symptoms" | "exam";
  options?: readonly Option[];
  hint?: string;
};

const option = (value: string, label: string): Option => ({ value, label });
const findingScope = [
  option("examined", "Examined"),
  option("limited", "Limited examination"),
  option("not-examined", "Not examined"),
  option("deferred", "Deferred"),
  option("not-indicated", "Not indicated"),
];
const sidedness = [option("left", "Left"), option("right", "Right"), option("bilateral", "Bilateral"), option("midline", "Midline")];
const bodySystems = [
  { key: "respiratory", label: "Respiratory", hint: "Document the observation or maneuver, site and side." },
  { key: "cardiovascular", label: "Cardiovascular", hint: "Record rate or rhythm, the location of findings and assessments actually performed." },
  { key: "abdominal", label: "Abdominal", hint: "Name the quadrant or site and the assessed maneuver." },
  { key: "neurological", label: "Neurological", hint: "Specify the tested function, scale and site when relevant." },
  { key: "musculoskeletal", label: "Musculoskeletal", hint: "Identify joint or site, movement and units if measured." },
  { key: "skin", label: "Skin", hint: "Record site, size, units, appearance and distribution when assessed." },
  { key: "headAndNeck", label: "Head and neck", hint: "State the structures actually examined and limitations." },
  { key: "specialtyExam", label: "Other specialty", hint: "Identify the module, method and specialty-specific findings." },
] as const;
const focusedExams: readonly Field[] = bodySystems.flatMap(({ key, label, hint }): Field[] => [
  { key: `${key}Scope`, label: `${label} examination scope`, mode: "options", options: findingScope },
  { key, label: `${label} findings`, mode: "exam", hint },
  { key: `${key}Laterality`, label: `${label} laterality`, mode: "options", options: sidedness },
]);

const reviewOptions = [
  option("verified", "Reviewed and verified"),
  option("reported", "Patient-reported, not yet verified"),
  option("unknown", "Unknown"),
  option("unavailable", "Unavailable"),
  option("declined", "Declined"),
  option("deferred", "Deferred"),
  option("not-indicated", "Not indicated"),
];

export const consultationGroups: readonly { title: string; fields: readonly Field[] }[] = [
  { title: "Patient and history", fields: [
    { key: "historySource", label: "History sources and verification", hint: "Patient, caregiver, desk intake or clinical record. Record who supplied which information." },
    { key: "proxyRole", label: "Caregiver, proxy, interpreter or communication preferences", hint: "Document the source, checked authority where applicable, and limits of information sharing." },
    { key: "visitCourse", label: "Onset and course", hint: "Record timing, duration and change over time." },
    { key: "symptomLocation", label: "Location, laterality and character" },
    { key: "impact", label: "Severity and functional impact" },
    { key: "triggers", label: "Pattern, aggravating and relieving factors" },
    { key: "associatedSymptoms", label: "Reported associated symptoms", mode: "symptoms" },
    { key: "negativeSymptoms", label: "Symptoms explicitly denied", mode: "symptoms", hint: "Only record symptoms the patient or other identified source explicitly denied." },
    { key: "targetedReview", label: "Targeted review of systems", hint: "Record only systems and questions actually reviewed." },
    { key: "priorEpisodes", label: "Prior episodes, actions and response" },
    { key: "relevantContext", label: "Pertinent context and exposures" },
    { key: "patientPriority", label: "Patient priorities and goals" },
    { key: "priorResult", label: "Prior results reviewed", hint: "Identify the result, date, source and why it is suitable for this encounter." },
    { key: "conditionsAndHistory", label: "Relevant conditions and procedures" },
    { key: "familyHistory", label: "Relevant family history" },
    { key: "socialContext", label: "Relevant social and functional context" },
    { key: "medicationReconciliation", label: "Medication reconciliation", mode: "options", options: reviewOptions },
    { key: "medicationDetails", label: "Medication reconciliation details", hint: "Record source, discrepancies and unresolved review." },
    { key: "allergyReconciliation", label: "Allergy review", mode: "options", options: [...reviewOptions, option("none-known", "No known allergies after review")] },
    { key: "allergyDetails", label: "Allergy and reaction details" },
    { key: "telehealthLocation", label: "Remote visit location and callback arrangement", hint: "Capture only the details required for safe clinical care." },
  ] },
  { title: "Examination", fields: [
    { key: "examScope", label: "Examination scope", mode: "options", options: [
      option("focused", "Focused examination"),
      option("comprehensive", "Comprehensive examination"),
      option("limited", "Limited examination"),
      option("not-examined", "Not examined"),
      option("deferred", "Deferred"),
    ] },
    { key: "examModality", label: "Examination modality", mode: "options", options: [
      option("in-person", "In person"), option("video", "Video"), option("audio-only", "Audio only"),
    ] },
    { key: "examSource", label: "Examination source and context", hint: "Record examiner, time, method, and patient-assisted or imported findings where relevant." },
    { key: "generalAppearance", label: "General appearance and distress", mode: "exam" },
    { key: "hydrationPerfusion", label: "Hydration, perfusion and colour", mode: "exam" },
    { key: "peripheralFindings", label: "Peripheral swelling and lymph node findings", mode: "exam" },
    ...focusedExams,
    { key: "examConsent", label: "Consent and chaperone when applicable" },
    { key: "examLimitations", label: "Limitations and evaluations not performed" },
  ] },
  { title: "Assessment and plan", fields: [
    { key: "diagnosticCertainty", label: "Diagnostic certainty", mode: "options", options: [
      option("symptom", "Symptom under evaluation"),
      option("provisional", "Provisional diagnosis"),
      option("established", "Established diagnosis"),
      option("uncertain", "Uncertain or deferred"),
    ] },
    { key: "advice", label: "Advice and decisions discussed" },
    { key: "returnPrecautions", label: "Return precautions and patient understanding" },
    { key: "followUp", label: "Follow-up action and reason" },
    { key: "followUpOwner", label: "Follow-up owner", mode: "text", hint: "Record who will act or acknowledge the next step." },
    { key: "followUpDate", label: "Follow-up due date", mode: "date" },
    { key: "note", label: "Additional clinical note" },
  ] },
];

export type ConsultationField = { key: string; label: string; value: string };
export type ConsultationDocument = {
  version: 1;
  template: VisitTemplate;
  fields: ConsultationField[];
};

export function isVisitTemplate(value: unknown): value is VisitTemplate {
  return visitTemplates.some((template) => template.id === value);
}

export function readConsultationDocument(raw: unknown): ConsultationDocument | null {
  if (!raw || typeof raw !== "object" || !("version" in raw) || raw.version !== 1
    || !("template" in raw) || !isVisitTemplate(raw.template)
    || !("fields" in raw) || !Array.isArray(raw.fields)) return null;
  const fields: ConsultationField[] = [];
  for (const entry of raw.fields) {
    if (!entry || typeof entry !== "object" || typeof entry.key !== "string"
      || typeof entry.label !== "string" || typeof entry.value !== "string") return null;
    fields.push({ key: entry.key, label: entry.label, value: entry.value });
  }
  return { version: 1, template: raw.template, fields };
}

export function consultationFromForm(form: FormData, existing: ConsultationDocument | null): ConsultationDocument | null {
  const template = form.get("consultationTemplate");
  if (!isVisitTemplate(template)) return null;
  const fields: ConsultationField[] = [];
  const knownKeys = new Set<string>();
  for (const { fields: definitions } of consultationGroups) {
    for (const definition of definitions) {
      knownKeys.add(definition.key);
      const name = definition.key === "note" ? "note" : `clinical-${definition.key}`;
      const input = form.get(name);
      if (input === null) continue;
      if (typeof input !== "string" || input.length > 6000) return null;
      if (!input.trim()) continue;
      if (input === "__retain__" && definition.options) {
        const previous = existing?.fields.find((field) => field.key === definition.key);
        if (!previous) return null;
        fields.push(previous);
        continue;
      }
      const value = definition.options
        ? definition.options.find((item) => item.value === input)?.label
        : input.trim();
      if (!value) return null;
      fields.push({ key: definition.key, label: definition.label, value });
    }
  }
  for (const field of existing?.fields ?? []) {
    if (!knownKeys.has(field.key)) fields.push(field);
  }
  return { version: 1, template, fields };
}

const terminology = {
  symptoms: ["abdominal pain", "chest pain", "cough", "dizziness", "ear pain", "fatigue", "fever", "headache", "joint pain", "nausea", "palpitations", "shortness of breath", "vomiting", "wheeze"],
  exam: ["accessory muscle use", "capillary refill", "crackles", "fixed gaze", "gait instability", "guarding", "joint swelling", "palpable lymph node", "peripheral oedema", "reduced air entry", "reduced range of motion", "tenderness", "wheeze"],
} as const;

export function consultationSuggestions(value: string, kind: keyof typeof terminology) {
  if (!value || /\s$/.test(value)) return [];
  const suffixes = [0, ...Array.from(value.matchAll(/[\s,;:]+/g), (match) => match.index + match[0].length)];
  for (const start of suffixes) {
    const partial = value.slice(start).toLocaleLowerCase();
    if (partial.length < 2) continue;
    const matches = terminology[kind].filter((term) => term.startsWith(partial) && term !== partial);
    if (matches.length) {
      return matches.slice(0, 5).map((term) => ({
        term,
        completion: `${value.slice(0, start)}${value.slice(start)}${term.slice(partial.length)}`,
      }));
    }
  }
  return [];
}
