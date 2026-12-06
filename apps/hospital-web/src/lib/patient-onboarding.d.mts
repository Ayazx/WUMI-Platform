export type OnboardingNextStep =
  | "answer_entry_question"
  | "find_record"
  | "confirm_match"
  | "claim_with_code"
  | "claim_with_otp"
  | "claim_in_person_pending"
  | "choose_path"
  | "minimum_identity"
  | "intake"
  | "deferred_waiting_for_visit"
  | "done";

export interface OnboardingState {
  status: "not_started" | "in_progress" | "completed" | "deferred";
  entry_answer: "visited_before" | "not_sure" | "never_visited" | null;
  path: "claim" | "self_onboard" | "defer_to_clinician" | null;
  patient_id: string | null;
  has_patient_row: boolean;
  has_minimum_identity: boolean;
  intake_status: string;
  pending_claim_assist: { kind: "in_person" | "otp"; status: string } | null;
  candidate: {
    patient_id: string;
    masked: { initials: string | null; birth_year: number | null; masked_identifier: string | null } | null;
  } | null;
  next_step: OnboardingNextStep;
  version: number;
}

export declare const WELCOME_LATER_COOKIE: string;
export declare const NEXT_STEPS: OnboardingNextStep[];
export declare const WELCOME_SLUGS: string[];
export function welcomePath(nextStep: string | null | undefined): string;
export function isWelcomeSlug(slug: string): boolean;
export function onboardingCard(state: Partial<OnboardingState> | null | undefined): {
  title: string;
  description: string;
  action: string;
  href: string;
  percent: number;
} | null;
export function normalizeIdentifier(raw: unknown): string | null;
export declare const NO_ID_REASONS: [string, string][];
export function isNoIdReason(value: unknown): boolean;
