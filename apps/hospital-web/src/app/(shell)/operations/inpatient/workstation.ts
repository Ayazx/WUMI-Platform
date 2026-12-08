import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

const root = "/operations/inpatient";
export const hospitalPaths = { home: root, ed: `${root}/ed`, mar: `${root}/mar`, handover: `${root}/handover` };
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const sbarFields = [
  ["situation", "Situation"], ["background", "Background"], ["assessment", "Assessment"],
  ["recommendation", "Recommendation"], ["open_actions", "Open actions"],
] as const;
export const vitalFields = [
  // Fat-finger guards (D117), matching rooming upper limits; 0 stays valid for an arrest. Same bounds in authz.ed_validate_vitals.
  ["heart_rate_bpm", "Heart rate (beats/min)", 0, 300],
  ["respiratory_rate_bpm", "Respiratory rate (breaths/min)", 0, 80],
  ["spo2_percent", "SpO₂ (%)", 0, 100],
  ["systolic_mmhg", "Systolic pressure (mmHg)", 0, 300],
  ["diastolic_mmhg", "Diastolic pressure (mmHg)", 0, 200],
  ["temperature_c", "Temperature (°C)", 25, 45],
] as const;

export type WorkstationStay = {
  id: string; ward: string; bed_label: string; patient_app_id: string; admitted_at: string;
  can_mar: boolean; can_handover: boolean; can_discharge_review: boolean; can_transfer: boolean;
};
export type Workstation = {
  ed: boolean; mar: boolean; handover: boolean; operate: boolean; transfer: boolean; stays: WorkstationStay[];
};
export type Escalation = {
  id: string; version: number; status: "requested" | "accepted" | "no_service_available" | "departed" | "cancelled";
  trigger: string; score: number | null; concern: string; specialty: string; updated_at: string;
  accepting_facility: string | null; accepting_clinician: string | null; fallback: string | null;
};

export async function hospitalContext() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  return { facility, supabase };
}

export async function getWorkstation({ facility, supabase }: Awaited<ReturnType<typeof hospitalContext>>) {
  if (!facility) return null;
  const { data, error } = await supabase.rpc("api_get_hospital_workstation", { p_facility_id: facility.id });
  return error ? null : data as Workstation;
}

export function readText(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function writeDateTime(value: string | null) {
  if (!value) return "Time unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi",
  }).format(new Date(value)) + " PKT";
}
