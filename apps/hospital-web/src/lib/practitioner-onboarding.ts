/**
 * Wave 13 Track 3 — solo-practice doctor and dentist onboarding (migration …000263).
 * Pure helpers shared by /join, /practice/setup and the super-admin review queue.
 * The database repeats every check; these only turn form fields into RPC payloads
 * and give the person a clear message before a round trip.
 */

export type PracticeType = "medical" | "dental";

/** Contract §3.3 (frozen): the PMDC dental specialties a dental practice must claim one of. */
export const DENTAL_SPECIALTY_CODES = [
  "family-dentistry",
  "operative-dentistry",
  "oral-oral-and-maxillofacial-surgery",
  "orthodontics",
  "periodontology",
  "prosthodontics",
] as const;

export const isDentalSpecialty = (code: string) =>
  (DENTAL_SPECIALTY_CODES as readonly string[]).includes(code);

/** Same pattern as the migration's CHECK; shortcut: format not confirmed against PMDC, widen if a real number is refused. */
export const PMDC_REGISTRATION_PATTERN = /^[0-9]{3,7}(-[0-9A-Z]{1,3}){0,2}$/;
export const normalizeRegistrationNo = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, "");

export const REGISTRATION_CATEGORIES = [
  { value: "full", label: "Full registration" },
  { value: "permanent", label: "Permanent registration" },
  { value: "temporary", label: "Temporary registration" },
] as const;

/** The server blind-indexes the 13 digits and never stores them. */
export function cnicDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 13 ? digits : null;
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const CREDENTIAL_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const CREDENTIAL_KINDS = [
  "pmdc_certificate",
  "degree",
  "specialty_certificate",
  "cnic_front",
  "cnic_back",
  "practice_photo",
  "register_screenshot",
] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

export const DOCUMENT_LABELS: Record<CredentialKind, string> = {
  pmdc_certificate: "PMDC registration certificate",
  degree: "Basic degree (MBBS or BDS)",
  specialty_certificate: "Specialty qualification certificate",
  cnic_front: "CNIC front",
  cnic_back: "CNIC back",
  practice_photo: "Practice photo",
  register_screenshot: "PMDC register screenshot",
};

/** Upload checks the browser can make before sending the file. */
export function uploadProblem(kind: string, mime: string, size: number): string | null {
  if (!(CREDENTIAL_KINDS as readonly string[]).includes(kind)) return "invalid_document_kind";
  if (!(CREDENTIAL_MIME as readonly string[]).includes(mime)) return "unsupported_mime";
  if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) return "file_too_large";
  return null;
}

type Fields = Record<string, string | undefined>;
const text = (value: string | undefined) => (value ?? "").trim();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string) => uuid.test(value);

export type VerificationPayload = {
  practice_type: PracticeType;
  pmdc_registration_no: string;
  registration_category: string;
  name_on_register: string;
  father_name_on_register: string | null;
  cnic: string;
  specialties: { code: string; qualification: { degree: string; institution: string; year: number }; certificate_document_id: string }[];
  document_ids: string[];
};

export const MAX_SPECIALTIES = 5;

/**
 * The credential form names its fields `specialty_<n>_code|degree|institution|year|certificate`
 * for n = 0..4 and `doc_<kind>` for the uploaded document ids. Empty specialty rows are skipped.
 */
export function buildVerificationPayload(fields: Fields): { payload: VerificationPayload } | { error: string } {
  const practiceType = text(fields.practice_type);
  if (practiceType !== "medical" && practiceType !== "dental") return { error: "invalid_argument" };
  const registration = normalizeRegistrationNo(fields.pmdc_registration_no ?? "");
  if (!PMDC_REGISTRATION_PATTERN.test(registration)) return { error: "invalid_registration_number" };
  const category = text(fields.registration_category);
  if (!REGISTRATION_CATEGORIES.some((c) => c.value === category)) return { error: "invalid_argument" };
  const name = text(fields.name_on_register);
  const father = text(fields.father_name_on_register);
  if (name.length < 3 || (father && father.length < 3)) return { error: "invalid_argument" };
  const cnic = cnicDigits(fields.cnic ?? "");
  if (!cnic) return { error: "invalid_argument" };

  const specialties: VerificationPayload["specialties"] = [];
  for (let i = 0; i < MAX_SPECIALTIES; i++) {
    const code = text(fields[`specialty_${i}_code`]);
    if (!code) continue;
    const degree = text(fields[`specialty_${i}_degree`]);
    const institution = text(fields[`specialty_${i}_institution`]);
    const year = Number(text(fields[`specialty_${i}_year`]));
    const certificate = text(fields[`specialty_${i}_certificate`]);
    if (!degree || !institution || !Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() || !isUuid(certificate)) {
      return { error: "qualification_evidence_required" };
    }
    specialties.push({ code, qualification: { degree, institution, year }, certificate_document_id: certificate });
  }
  if (specialties.length === 0) return { error: "specialty_required" };
  if (new Set(specialties.map((s) => s.code)).size !== specialties.length) return { error: "invalid_argument" };
  const hasDental = specialties.some((s) => isDentalSpecialty(s.code));
  if (practiceType === "dental" && !hasDental) return { error: "dental_specialty_required" };
  if (practiceType === "medical" && specialties.every((s) => isDentalSpecialty(s.code))) return { error: "medical_specialty_required" };

  const documentIds = CREDENTIAL_KINDS.filter((k) => k !== "register_screenshot" && k !== "specialty_certificate")
    .map((k) => text(fields[`doc_${k}`]))
    .filter(Boolean);
  if (documentIds.some((id) => !isUuid(id))) return { error: "invalid_argument" };
  if (!text(fields.doc_pmdc_certificate) || !text(fields.doc_degree)) return { error: "qualification_evidence_required" };

  return {
    payload: {
      practice_type: practiceType,
      pmdc_registration_no: registration,
      registration_category: category,
      name_on_register: name,
      father_name_on_register: father || null,
      cnic,
      specialties,
      document_ids: documentIds,
    },
  };
}

export type ReviewEvidence = {
  register_checked_at: string;
  register_url: string;
  register_screenshot_document_id: string;
  registration_status_seen: string;
  registration_valid_until: string;
  name_and_father_name_match: boolean;
  specialties: { code: string; verified: boolean; qualification_seen: string | null }[];
  attestation: boolean;
};

export const PMDC_REGISTER_URL = /^https:\/\/([a-z0-9-]+\.)*pmdc\.pk(\/|$)/;

/**
 * The review form names per-specialty fields `verify_<code>` ("yes"|"no") and
 * `seen_<code>` (what qualification the register showed). `now` is injectable for tests.
 */
export function buildReviewEvidence(fields: Fields, claimedCodes: readonly string[], now = new Date()): { evidence: ReviewEvidence } | { error: string } {
  const url = text(fields.register_url);
  const screenshot = text(fields.register_screenshot_document_id);
  const status = text(fields.registration_status_seen);
  const validUntil = text(fields.registration_valid_until);
  if (!PMDC_REGISTER_URL.test(url) || !isUuid(screenshot) || status.length < 2) return { error: "evidence_required" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil) || validUntil <= now.toISOString().slice(0, 10)) return { error: "evidence_required" };
  if (fields.name_and_father_name_match !== "yes" || fields.attestation !== "yes") return { error: "evidence_required" };
  const specialties = claimedCodes.map((code) => {
    const verified = fields[`verify_${code}`] === "yes";
    const seen = text(fields[`seen_${code}`]);
    return { code, verified, qualification_seen: seen || null };
  });
  if (specialties.some((s) => s.verified && !s.qualification_seen)) return { error: "evidence_required" };
  return {
    evidence: {
      register_checked_at: now.toISOString(),
      register_url: url,
      register_screenshot_document_id: screenshot,
      registration_status_seen: status,
      registration_valid_until: validUntil,
      name_and_father_name_match: true,
      specialties,
      attestation: true,
    },
  };
}

export const REVIEW_DECISIONS = ["start_review", "request_info", "approve", "reject", "suspend", "reinstate"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];
export const decisionNeedsEvidence = (d: ReviewDecision) => d === "approve" || d === "reinstate";
export const decisionNeedsReason = (d: ReviewDecision) => d === "request_info" || d === "reject" || d === "suspend";

/** Which review actions the queue offers for a status; mirrors the RPC's transition table. */
export function allowedDecisions(status: string): ReviewDecision[] {
  switch (status) {
    case "submitted": return ["start_review", "request_info", "reject"];
    case "needs_info": return ["start_review", "reject"];
    case "in_review": return ["approve", "request_info", "reject"];
    case "approved": return ["suspend"];
    case "suspended": return ["reinstate"];
    default: return [];
  }
}

export const STATUS_COPY: Record<string, { title: string; body: string }> = {
  not_started: { title: "Send your PMDC details", body: "Add your registration, your specialty and the documents below. A Wumi reviewer checks them against the PMDC register." },
  submitted: { title: "Application received", body: "A reviewer will check your registration against the PMDC register, usually within two working days." },
  in_review: { title: "A reviewer is checking your registration", body: "We are matching your details and specialty against the PMDC register. You don't need to do anything yet." },
  needs_info: { title: "The reviewer needs something from you", body: "Read the note below, then correct your details and send the application again." },
  approved: { title: "You are verified", body: "Your practice is ready. Finish the setup steps so patients can find and book you." },
  rejected: { title: "Application not approved", body: "Read the reason below. If something was wrong, you can send a new application." },
  suspended: { title: "Your practice is paused", body: "New bookings are paused and your profile is hidden. Existing appointments stay as they are. Contact Wumi support." },
  expired: { title: "Your PMDC registration has expired on our records", body: "Renew your PMDC registration, then send a new application so we can check the new valid-until date." },
};

export const SETUP_STEPS = [
  { key: "practice", label: "Practice name and address" },
  { key: "hours", label: "Consultation hours" },
  { key: "fee_and_modes", label: "Fee and consultation modes" },
  { key: "services", label: "Services" },
  { key: "profile", label: "Profile, photo and languages" },
  { key: "preview", label: "Preview your public profile" },
  { key: "publish", label: "Send for publication" },
] as const;
export type SetupStepKey = (typeof SETUP_STEPS)[number]["key"];
export const isSetupStep = (value: string): value is SetupStepKey => SETUP_STEPS.some((s) => s.key === value);

/** First unfinished step from the RPC's setup_checklist; preview has no done flag of its own. */
export function nextSetupStep(checklist: readonly { key: string; done: boolean }[]): SetupStepKey | null {
  const open = checklist.find((item) => !item.done && item.key !== "publish");
  if (open && isSetupStep(open.key)) return open.key;
  return checklist.some((item) => item.key === "publish" && !item.done) ? "preview" : null;
}

export const PROVINCES = ["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Jammu and Kashmir"] as const;

/** "1,500" or "1500.50" rupees → minor units (paisa). */
export function rupeesToMinor(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** One entry per line or comma, trimmed, without repeats. */
export function parseList(raw: string): string[] {
  return [...new Set(raw.split(/[\n,]/).map((s) => s.trim()).filter(Boolean))];
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export type HoursRow = { weekday: number; open: boolean; starts: string; ends: string; slotMinutes: number; id: string | null };

/** The hours form names fields `day_<0-6>_open|starts|ends|id` plus one `slot_minutes`. */
export function parseHoursForm(
  fields: Fields,
  // A clinic may close every day to stop new bookings for a clinician; onboarding must open one.
  { allowAllClosed = false }: { allowAllClosed?: boolean } = {},
): { rows: HoursRow[] } | { error: string } {
  const slot = Number(text(fields.slot_minutes));
  if (!Number.isInteger(slot) || slot < 5 || slot > 240) return { error: "invalid_slot_minutes" };
  const rows: HoursRow[] = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    const open = fields[`day_${weekday}_open`] === "on";
    const starts = text(fields[`day_${weekday}_starts`]);
    const ends = text(fields[`day_${weekday}_ends`]);
    const id = text(fields[`day_${weekday}_id`]);
    if (open && (!/^\d{2}:\d{2}$/.test(starts) || !/^\d{2}:\d{2}$/.test(ends) || ends <= starts)) return { error: "invalid_window" };
    rows.push({ weekday, open, starts: starts || "09:00", ends: ends || "17:00", slotMinutes: slot, id: isUuid(id) ? id : null });
  }
  if (!allowAllClosed && !rows.some((r) => r.open)) return { error: "invalid_window" };
  return { rows };
}

export type Qualification = { degree: string; institution: string; year: string };

/** One qualification per line: "Degree, Institution, Year" (institution and year optional). */
export function parseQualifications(raw: string): Qualification[] {
  return raw.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(",").map((p) => p.trim());
    const year = parts.length > 1 && /^\d{4}$/.test(parts[parts.length - 1]) ? parts.pop()! : "";
    const [degree, ...rest] = parts;
    return { degree, institution: rest.join(", "), year };
  });
}

export const formatQualifications = (items: readonly Partial<Qualification>[] | null | undefined) =>
  (items ?? []).map((q) => [q.degree, q.institution, q.year].filter(Boolean).join(", ")).join("\n");

/** decision_reason is reviewer free text, except the one code the review RPC writes itself. */
export const decisionReasonText = (reason: string) =>
  reason === "no_verified_specialty"
    ? "None of your specialties could be confirmed on the PMDC register. Check that each specialty and qualification matches the register, then send again."
    : reason;
