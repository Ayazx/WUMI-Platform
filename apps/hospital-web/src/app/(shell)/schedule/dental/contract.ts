import { publicErrorCode, refusal } from "@/lib/errors";

export const DENTAL_SCHEDULE = "/schedule/dental";

export type DentalResource = {
  id: string;
  kind: "chair" | "assistant";
  label: string;
  active?: boolean;
  weekday_mask?: number;
  starts_at_local?: string | null;
  ends_at_local?: string | null;
  cleanup_minutes?: number;
};

export type DentalPractitioner = { id: string; given_name: string | null; family_name: string | null };

export type DentalSlot = {
  start: string;
  end: string;
  start_local: string;
  end_local: string;
};

export type DentalFilters = Partial<Record<"date" | "practitioner" | "chair" | "assistant" | "waitlist", string>>;
export type DentalFollowup = { id: string; given_name: string | null; family_name: string | null; app_id: string };
export type DentalWaitlistItem = DentalFollowup & { on_or_after: string };
export type DentalRecallItem = DentalFollowup & { recall_due: string };

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return uuid.test(value);
}

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readDentalFilters(read: (key: string) => string): DentalFilters {
  const filters: DentalFilters = {};
  const date = read("date");
  if (isCalendarDate(date)) filters.date = date;
  for (const key of ["practitioner", "chair", "assistant", "waitlist"] as const) {
    const id = read(key);
    if (isUuid(id)) filters[key] = id;
  }
  return filters;
}

export function dentalSchedulePath(filters: DentalFilters, messages: Record<string, string> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...messages })) {
    if (value) params.set(key, value);
  }
  return params.size ? `${DENTAL_SCHEDULE}?${params}` : DENTAL_SCHEDULE;
}


const dentalErrors: Record<string, string> = {
  patient_match_ambiguous: "More than one record matched. Ask reception to resolve the duplicate before booking.",
  duplicate_resource: "A dental resource of that type already uses this name.",
  invalid_resources: "One of the selected resources is unavailable. Refresh the schedule and choose again.",
  invalid_practitioner: "This dentist is no longer available at this facility.",
  request_changed: "This request was already used for different details. Refresh the schedule and select a time.",
  slot_taken: "That combination is no longer available. Choose an updated time or change the date, chair or assistant.",
  invalid_resource_hours: "Select working days and valid start and end times. A chair cleanup buffer can be up to 120 minutes.",
  invalid_online_team: "Choose an active dentist, a chair and an assistant for online booking.",
  invalid_waitlist_date: "Choose today or a later date in this facility’s timezone.",
  patient_not_registered_here: "The waitlist is for patients this clinic already sees. Book this patient's first visit from Available times instead.",
  already_waitlisted: "This patient already has an open waitlist entry at this facility.",
  waitlist_closed: "This waitlist entry has already been resolved or is outside this facility.",
  waitlist_before_earliest_date: "Choose a date on or after the patient’s earliest requested date.",
  recall_not_available: "This recall is no longer assigned to you or has already been resolved.",
  not_authorized: "Your role does not permit this action at the selected facility.",
  dental_not_enabled: "Dental scheduling is not switched on for this facility yet. Ask Wumi support to turn it on.",
};

export function dentalErrorCode(raw?: string | null) {
  return raw && Object.hasOwn(dentalErrors, raw) ? raw : publicErrorCode(raw);
}

export function dentalNotice(raw?: string | null) {
  const code = dentalErrorCode(raw);
  return Object.hasOwn(dentalErrors, code) ? `${dentalErrors[code]} (${code})` : refusal(code);
}
