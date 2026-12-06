// Patient entry branch (wave 13, Track 1). The server computes `next_step`
// (api_get_my_onboarding_state, WAVE13-CONTRACTS.md §3.1); web and Flutter only map it to a screen.

/** Cookie set by "Not now": stops the first-run redirect on this device for 30 days. */
export const WELCOME_LATER_COOKIE = "wumi_welcome_later";

/** Frozen next_step values, in the order a patient usually meets them. */
export const NEXT_STEPS = [
  "answer_entry_question",
  "find_record",
  "confirm_match",
  "claim_with_code",
  "claim_with_otp",
  "claim_in_person_pending",
  "choose_path",
  "minimum_identity",
  "intake",
  "deferred_waiting_for_visit",
  "done",
];

/** URL segment under /patient/welcome for each next_step. `done` has none: it leaves the flow. */
const SLUG_BY_STEP = {
  answer_entry_question: "question",
  find_record: "find",
  confirm_match: "confirm",
  claim_with_code: "code",
  claim_with_otp: "otp",
  claim_in_person_pending: "desk",
  choose_path: "setup",
  minimum_identity: "identity",
  intake: "intake",
  deferred_waiting_for_visit: "waiting",
};

/** Screens a patient may open directly. `lost` is the lost-code choice reached from `confirm`. */
export const WELCOME_SLUGS = [...Object.values(SLUG_BY_STEP), "lost"];

export function welcomePath(nextStep) {
  const slug = SLUG_BY_STEP[nextStep];
  return slug ? `/patient/welcome/${slug}` : "/patient";
}

export function isWelcomeSlug(slug) {
  return WELCOME_SLUGS.includes(slug);
}

/** The home-page card for an unfinished branch, or null when there is nothing left to do. */
export function onboardingCard(state) {
  const step = state?.next_step;
  if (!step || step === "done" || !NEXT_STEPS.includes(step)) return null;
  const href = welcomePath(step);
  const cards = {
    answer_entry_question: ["Set up your health profile", "Answer one question to get started.", "Start", 0],
    find_record: ["Find your clinic record", "Enter your CNIC to look for the record your clinic made.", "Continue", 25],
    confirm_match: ["Is this your record?", "Check the record we found and link it to your account.", "Continue", 50],
    claim_with_code: ["Link your clinic record", "Enter the code your clinic gave you.", "Enter code", 60],
    claim_with_otp: ["Enter your one-time code", "We sent a code to the phone your clinic has.", "Enter code", 75],
    claim_in_person_pending: ["Reception will link your record", "Bring your original CNIC to your next visit.", "What to bring", 75],
    choose_path: ["Set up your health profile", "Choose to do it now or with your doctor.", "Continue", 25],
    minimum_identity: ["Add your basic details", "Name, date of birth and phone number.", "Continue", 40],
    intake: ["Add your health history", "About 10 to 15 minutes. Save and come back any time.", "Continue", 60],
    deferred_waiting_for_visit: ["Your doctor will help you finish", "We'll complete your health history at your first visit.", "Details", 50],
  };
  const [title, description, action, percent] = cards[step];
  return { title, description, action, href, percent };
}

/** CNIC or B-form: 13 digits, dashes and spaces allowed. Returns the digits or null. */
export function normalizeIdentifier(raw) {
  const text = String(raw ?? "").trim();
  if (!/^[\d\s-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length === 13 ? digits : null;
}

/** Reasons accepted instead of an ID document (api_choose_onboarding_path p_no_identifier_reason). */
export const NO_ID_REASONS = [
  ["not_issued_yet", "My CNIC has not been issued yet"],
  ["child_without_bform", "This is a child without a B-form yet"],
  ["lost_or_expired", "My ID is lost or expired"],
  ["will_show_at_visit", "I will show my ID at my visit"],
];

export function isNoIdReason(value) {
  return NO_ID_REASONS.some(([key]) => key === value);
}
