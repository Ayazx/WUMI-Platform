import type { Provider, TaskResult } from "./index.mjs";

export type Urgency = "self_care_information" | "routine" | "soon_within_week" | "urgent_same_day" | "emergency";
export type NavigationOutput = {
  urgency: Urgency;
  red_flags_detected: string[];
  specialty_codes: string[];
  care_setting: "doctor" | "dentist" | "either";
  reason_plain: string;
  questions_asked: string[];
  confidence: "low" | "medium" | "high";
};

export const TASK: "symptom_navigation";
export const URGENCIES: Urgency[];
export const BLOCKLIST: { kind: "diagnosis" | "medicine"; re: RegExp }[];
export const REASON_TEMPLATES: Record<Urgency, string>;
export function urgencyRank(u: string): number;
export function validateOutput(o: unknown): { ok: boolean; errors: string[] };
export function scanReason(text: unknown): string[];
export function urgencyFloor(answers?: Record<string, unknown>): Urgency;
export function postValidate(
  output: NavigationOutput,
  ctx: { bookable: string[]; redFlagCodes: string[]; answers?: Record<string, unknown>; careSetting?: string | null },
): { urgency: Urgency; red_flags: string[]; care_setting: string; specialty_codes: string[]; reason_plain: string };
export function buildVars(context: Record<string, unknown>, complaintText: string): Record<string, unknown>;
export function runSymptomNavigation(args: {
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
  sessionId: string;
  complaintText: string;
  provider: Provider;
}): Promise<TaskResult>;
