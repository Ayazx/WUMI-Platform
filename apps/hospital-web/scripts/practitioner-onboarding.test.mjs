import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedDecisions,
  buildReviewEvidence,
  buildVerificationPayload,
  cnicDigits,
  DENTAL_SPECIALTY_CODES,
  formatQualifications,
  isDentalSpecialty,
  nextSetupStep,
  parseHoursForm,
  parseList,
  parseQualifications,
  rupeesToMinor,
  uploadProblem,
} from "../src/lib/practitioner-onboarding.ts";

const DOC = "11111111-1111-4111-8111-111111111111";
const CERT = "22222222-2222-4222-8222-222222222222";
const SHOT = "33333333-3333-4333-8333-333333333333";

const form = (overrides = {}) => ({
  practice_type: "dental",
  pmdc_registration_no: " 12345-d ",
  registration_category: "full",
  name_on_register: "Ayesha Khan",
  father_name_on_register: "Imran Khan",
  cnic: "35202-1234567-1",
  specialty_0_code: "orthodontics",
  specialty_0_degree: "FCPS Orthodontics",
  specialty_0_institution: "CPSP",
  specialty_0_year: "2016",
  specialty_0_certificate: CERT,
  doc_pmdc_certificate: DOC,
  doc_degree: DOC.replace(/1/g, "4"),
  ...overrides,
});

test("dental set is the frozen six and drives the practice-type rule", () => {
  assert.equal(DENTAL_SPECIALTY_CODES.length, 6);
  assert.ok(isDentalSpecialty("orthodontics") && !isDentalSpecialty("cardiology"));
});

test("a valid dentist submission becomes the RPC payload, CNIC as 13 digits", () => {
  const built = buildVerificationPayload(form());
  assert.ok("payload" in built, JSON.stringify(built));
  assert.equal(built.payload.pmdc_registration_no, "12345-D");
  assert.equal(built.payload.cnic, "3520212345671");
  assert.deepEqual(built.payload.specialties, [
    { code: "orthodontics", qualification: { degree: "FCPS Orthodontics", institution: "CPSP", year: 2016 }, certificate_document_id: CERT },
  ]);
  assert.equal(built.payload.document_ids.length, 2);
});

test("submission refusals match the contract codes", () => {
  const code = (o) => buildVerificationPayload(form(o)).error;
  assert.equal(code({ specialty_0_code: "" }), "specialty_required");
  assert.equal(code({ specialty_0_code: "cardiology" }), "dental_specialty_required");
  assert.equal(code({ practice_type: "medical" }), "medical_specialty_required");
  assert.equal(code({ specialty_0_certificate: "" }), "qualification_evidence_required");
  assert.equal(code({ specialty_0_year: "1890" }), "qualification_evidence_required");
  assert.equal(code({ doc_degree: "" }), "qualification_evidence_required");
  assert.equal(code({ pmdc_registration_no: "12" }), "invalid_registration_number");
  assert.equal(code({ cnic: "123" }), "invalid_argument");
  assert.equal(code({ registration_category: "provisional" }), "invalid_argument");
  assert.equal(code({ specialty_1_code: "orthodontics", specialty_1_degree: "x", specialty_1_institution: "y", specialty_1_year: "2010", specialty_1_certificate: CERT }), "invalid_argument");
  assert.equal(buildVerificationPayload(form({ father_name_on_register: "" })).payload.father_name_on_register, null);
});

test("review evidence needs a pmdc.pk page, screenshot, future validity, match and attestation", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  const fields = {
    register_url: "https://www.pmdc.pk/register?q=12345",
    register_screenshot_document_id: SHOT,
    registration_status_seen: "Valid",
    registration_valid_until: "2028-01-31",
    name_and_father_name_match: "yes",
    attestation: "yes",
    verify_orthodontics: "yes",
    seen_orthodontics: "FCPS Orthodontics",
    verify_periodontology: "no",
  };
  const ok = buildReviewEvidence(fields, ["orthodontics", "periodontology"], now);
  assert.ok("evidence" in ok);
  assert.deepEqual(ok.evidence.specialties, [
    { code: "orthodontics", verified: true, qualification_seen: "FCPS Orthodontics" },
    { code: "periodontology", verified: false, qualification_seen: null },
  ]);
  assert.equal(ok.evidence.register_checked_at, now.toISOString());
  const refused = (o) => buildReviewEvidence({ ...fields, ...o }, ["orthodontics"], now).error;
  assert.equal(refused({ register_url: "https://pmdc.pk.evil.com/x" }), "evidence_required");
  assert.equal(refused({ register_url: "http://pmdc.pk/" }), "evidence_required");
  assert.equal(refused({ registration_valid_until: "2026-12-06" }), "evidence_required");
  assert.equal(refused({ attestation: undefined }), "evidence_required");
  assert.equal(refused({ name_and_father_name_match: "no" }), "evidence_required");
  assert.equal(refused({ seen_orthodontics: "" }), "evidence_required");
  assert.equal(refused({ register_screenshot_document_id: "x" }), "evidence_required");
});

test("queue offers only the transitions the RPC allows", () => {
  assert.deepEqual(allowedDecisions("submitted"), ["start_review", "request_info", "reject"]);
  assert.deepEqual(allowedDecisions("in_review"), ["approve", "request_info", "reject"]);
  assert.deepEqual(allowedDecisions("approved"), ["suspend"]);
  assert.deepEqual(allowedDecisions("suspended"), ["reinstate"]);
  assert.deepEqual(allowedDecisions("rejected"), []);
  assert.deepEqual(allowedDecisions("expired"), []);
});

test("upload checks mirror the credential table limits", () => {
  assert.equal(uploadProblem("pmdc_certificate", "application/pdf", 1000), null);
  assert.equal(uploadProblem("selfie", "application/pdf", 1000), "invalid_document_kind");
  assert.equal(uploadProblem("degree", "image/gif", 1000), "unsupported_mime");
  assert.equal(uploadProblem("degree", "image/png", 10 * 1024 * 1024 + 1), "file_too_large");
  assert.equal(uploadProblem("degree", "image/png", 0), "file_too_large");
});

test("setup checklist resumes at the first open step, then preview before publish", () => {
  const list = (done) => ["practice", "hours", "fee_and_modes", "services", "profile", "publish"].map((key) => ({ key, done: done.includes(key) }));
  assert.equal(nextSetupStep(list([])), "practice");
  assert.equal(nextSetupStep(list(["practice"])), "hours");
  assert.equal(nextSetupStep(list(["practice", "hours", "fee_and_modes", "services", "profile"])), "preview");
  assert.equal(nextSetupStep(list(["practice", "hours", "fee_and_modes", "services", "profile", "publish"])), null);
});

test("hours form: one window per day, closed days kept only when they exist", () => {
  const parsed = parseHoursForm({
    slot_minutes: "15",
    day_1_open: "on", day_1_starts: "17:00", day_1_ends: "21:00",
    day_2_starts: "09:00", day_2_ends: "12:00", day_2_id: CERT,
  });
  assert.ok("rows" in parsed);
  assert.deepEqual(parsed.rows[1], { weekday: 1, open: true, starts: "17:00", ends: "21:00", slotMinutes: 15, id: null });
  assert.equal(parsed.rows[2].open, false);
  assert.equal(parsed.rows[2].id, CERT);
  assert.equal(parseHoursForm({ slot_minutes: "15", day_1_open: "on", day_1_starts: "21:00", day_1_ends: "17:00" }).error, "invalid_window");
  assert.equal(parseHoursForm({ slot_minutes: "15" }).error, "invalid_window");
  // FB-D51: the clinic availability page may close every day; existing rows are deactivated.
  const closed = parseHoursForm({ slot_minutes: "15", day_2_starts: "09:00", day_2_ends: "12:00", day_2_id: CERT }, { allowAllClosed: true });
  assert.ok("rows" in closed);
  assert.equal(closed.rows.every((r) => !r.open), true);
  assert.equal(closed.rows[2].id, CERT);
  assert.equal(parseHoursForm({ slot_minutes: "2", day_1_open: "on", day_1_starts: "09:00", day_1_ends: "10:00" }).error, "invalid_slot_minutes");
});

test("small parsers", () => {
  assert.equal(cnicDigits("35202-1234567-1"), "3520212345671");
  assert.equal(cnicDigits("3520-1"), null);
  assert.equal(rupeesToMinor("1,500"), 150000);
  assert.equal(rupeesToMinor("1500.5"), 150050);
  assert.equal(rupeesToMinor("-5"), null);
  assert.deepEqual(parseList("Urdu, English\nUrdu\n\n Punjabi "), ["Urdu", "English", "Punjabi"]);
  const quals = parseQualifications("FCPS Cardiology, CPSP, 2015\nMBBS, King Edward Medical University, Lahore, 2008\nMRCP");
  assert.deepEqual(quals, [
    { degree: "FCPS Cardiology", institution: "CPSP", year: "2015" },
    { degree: "MBBS", institution: "King Edward Medical University, Lahore", year: "2008" },
    { degree: "MRCP", institution: "", year: "" },
  ]);
  assert.deepEqual(parseQualifications(formatQualifications(quals)), quals);
});
