"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { authCookieOptions } from "@/lib/auth/session";
import { normalizeCardInput } from "@/lib/card-input";
import { readSchedulePatient, SCHEDULE_PATIENT_COOKIE } from "@/lib/schedule-selection";
import { sealSelection } from "@/lib/selection-cookie";
import { createServerSupabase } from "@/lib/supabase/server";
import { DENTAL_SCHEDULE, dentalErrorCode, dentalSchedulePath, isCalendarDate, isUuid, readDentalFilters } from "./contract";
import { findDentalPatient } from "./patient-selection";

function readField(values: FormData, key: string) {
  const value = values.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function context(values: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, DENTAL_SCHEDULE);
  const organizationId = facility.organization_id;
  const filters = readDentalFilters((key) => readField(values, key));
  if (readField(values, "facilityId") !== organizationId) {
    redirect(dentalSchedulePath({}, { err: "facility_not_available" }));
  }
  return { supabase, organizationId, filters };
}

export async function selectDentalPatient(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  delete filters.waitlist;
  const store = await cookies();
  const selector = normalizeCardInput(readField(values, "q"));
  if (!selector) {
    store.delete(SCHEDULE_PATIENT_COOKIE);
    redirect(dentalSchedulePath(filters, { err: "lookup_input_required" }));
  }
  const { data, error } = await findDentalPatient(supabase, selector);
  if (error || data?.found !== true || !isUuid(data?.patient_id ?? "")) {
    store.delete(SCHEDULE_PATIENT_COOKIE);
    redirect(error
      ? dentalSchedulePath(filters, { err: dentalErrorCode(error.message) })
      : dentalSchedulePath(filters, { lookup: "none" }));
  }
  const { data: identity } = await supabase.auth.getUser();
  if (!identity.user) redirect("/login");
  store.set(
    SCHEDULE_PATIENT_COOKIE,
    sealSelection(selector, data.patient_id, identity.user.id, organizationId),
    { ...authCookieOptions(), maxAge: 30 * 60 },
  );
  redirect(dentalSchedulePath(filters));
}

export async function clearDentalPatient(values: FormData) {
  const { filters } = await context(values);
  delete filters.waitlist;
  (await cookies()).delete(SCHEDULE_PATIENT_COOKIE);
  redirect(dentalSchedulePath(filters));
}

export async function bookDentalSlot(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const requestId = readField(values, "requestId");
  const start = readField(values, "start");
  const end = readField(values, "end");
  const offsetTime = /T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (!filters.practitioner || !filters.chair || !filters.assistant || !filters.date ||
      !isUuid(requestId) || !offsetTime.test(start) || !offsetTime.test(end) ||
      !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) ||
      Date.parse(start) >= Date.parse(end)) {
    redirect(dentalSchedulePath(filters, { err: "invalid_argument" }));
  }

  const args = {
    p_organization_id: organizationId,
    p_practitioner_id: filters.practitioner,
    p_chair_id: filters.chair,
    p_assistant_id: filters.assistant,
    p_start_time: start,
    p_end_time: end,
    p_request_id: requestId,
  };
  const { data, error } = filters.waitlist
    ? await supabase.rpc("api_book_dental_waitlist_appointment", { ...args, p_waitlist_id: filters.waitlist })
    : await (async () => {
      const patient = await readSchedulePatient(supabase, organizationId, findDentalPatient);
      if (!patient || patient.patient_id !== readField(values, "patientId")) {
        redirect(dentalSchedulePath(filters, { err: "patient_selection_expired" }));
      }
      return supabase.rpc("api_book_dental_appointment", { ...args, p_patient_id: patient.patient_id });
    })();
  if (error || data?.ok !== true || !isUuid(data?.appointment_id ?? "")) {
    const err = dentalErrorCode(error?.message ?? data?.reason);
    redirect(dentalSchedulePath(filters, { err }));
  }
  (await cookies()).delete(SCHEDULE_PATIENT_COOKIE);
  redirect(`/queue?${new URLSearchParams({ ok: "booked", date: filters.date })}`);
}

export async function addDentalResource(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const kind = readField(values, "kind");
  const label = readField(values, "label");
  if (!["chair", "assistant"].includes(kind) || !label || label.length > 100) {
    redirect(dentalSchedulePath(filters, { err: "invalid_argument" }));
  }
  const { data, error } = await supabase.rpc("api_add_dental_resource", {
    p_organization_id: organizationId,
    p_kind: kind,
    p_label: label,
  });
  if (error || data?.ok !== true || !isUuid(data?.resource_id ?? "")) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  redirect(dentalSchedulePath(filters, { ok: "resource_added" }));
}

export async function setDentalResourceHours(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const id = readField(values, "resourceId");
  const start = readField(values, "starts");
  const end = readField(values, "ends");
  const weekdays = new Set(values.getAll("weekday"));
  const mask = Array.from({ length: 7 }, (_, index) => index)
    .reduce((result, index) => weekdays.has(String(index)) ? result | (1 << index) : result, 0);
  const cleanup = readField(values, "cleanup") || "0";
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!isUuid(id) || !mask || !/^\d{1,3}$/.test(cleanup) || Number(cleanup) > 120 ||
      ((start || end) && (!time.test(start) || !time.test(end) || start >= end))) {
    redirect(dentalSchedulePath(filters, { err: "invalid_resource_hours" }));
  }
  const { data, error } = await supabase.rpc("api_set_dental_resource_hours", {
    p_organization_id: organizationId,
    p_resource_id: id,
    p_active: values.has("active"),
    p_weekday_mask: mask,
    p_starts_at_local: start || null,
    p_ends_at_local: end || null,
    p_cleanup_minutes: Number(cleanup),
  });
  if (error || data?.ok !== true) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  redirect(dentalSchedulePath(filters, { ok: "resource_hours_saved" }));
}

// FB-D40: the dentist, chair and assistant that patients can book online.
export async function setDentalOnlineTeam(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const practitioner = readField(values, "onlinePractitioner");
  const chair = readField(values, "onlineChair");
  const assistant = readField(values, "onlineAssistant");
  if (!isUuid(practitioner) || !isUuid(chair) || !isUuid(assistant)) {
    redirect(dentalSchedulePath(filters, { err: "invalid_online_team" }));
  }
  const { data, error } = await supabase.rpc("api_set_dental_online_team", {
    p_organization_id: organizationId,
    p_practitioner_id: practitioner,
    p_chair_id: chair,
    p_assistant_id: assistant,
    p_enabled: values.has("onlineEnabled"),
  });
  if (error || data?.ok !== true) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  redirect(dentalSchedulePath(filters, { ok: "online_team_saved" }));
}

export async function addDentalWaitlist(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const patient = await readSchedulePatient(supabase, organizationId, findDentalPatient);
  const earliest = readField(values, "earliest");
  if (!patient || patient.patient_id !== readField(values, "patientId")) {
    redirect(dentalSchedulePath(filters, { err: "patient_selection_expired" }));
  }
  if (!isCalendarDate(earliest)) {
    redirect(dentalSchedulePath(filters, { err: "invalid_waitlist_date" }));
  }
  const { data, error } = await supabase.rpc("api_add_dental_waitlist", {
    p_organization_id: organizationId,
    p_patient_id: patient.patient_id,
    p_on_or_after: earliest,
  });
  if (error || data?.ok !== true) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  redirect(dentalSchedulePath(filters, { ok: "waitlist_added" }));
}

export async function dismissDentalWaitlist(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const id = readField(values, "waitlistId");
  if (!isUuid(id)) redirect(dentalSchedulePath(filters, { err: "waitlist_closed" }));
  const { data, error } = await supabase.rpc("api_dismiss_dental_waitlist", {
    p_organization_id: organizationId,
    p_waitlist_id: id,
  });
  if (error || data?.ok !== true) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  if (filters.waitlist === id) delete filters.waitlist;
  redirect(dentalSchedulePath(filters, { ok: "waitlist_dismissed" }));
}

export async function closeDentalRecall(values: FormData) {
  const { supabase, organizationId, filters } = await context(values);
  const stageId = readField(values, "stageId");
  if (!isUuid(stageId)) redirect(dentalSchedulePath(filters, { err: "recall_not_available" }));
  const { data, error } = await supabase.rpc("api_close_dental_recall", {
    p_organization_id: organizationId,
    p_stage_id: stageId,
  });
  if (error || data?.ok !== true) {
    redirect(dentalSchedulePath(filters, { err: dentalErrorCode(error?.message ?? data?.reason) }));
  }
  redirect(dentalSchedulePath(filters, { ok: "recall_closed" }));
}
