// min/max are fat-finger guards in the form (e.g. 98.6 typed into °C), not clinical alert limits.
export const ROOMING_FIELDS = [
  { key: "systolic", label: "Systolic BP", unit: "mmHg", step: "1", min: 40, max: 300 },
  { key: "diastolic", label: "Diastolic BP", unit: "mmHg", step: "1", min: 20, max: 200 },
  { key: "pulse", label: "Pulse", unit: "beats/min", step: "1", min: 20, max: 300 },
  { key: "temperature", label: "Temperature", unit: "°C", step: "0.1", min: 25, max: 45 },
  { key: "weight", label: "Weight", unit: "kg", step: "0.1", min: 0.3, max: 400 },
  { key: "oxygen_saturation", label: "Oxygen saturation", unit: "%", step: "0.1", min: 30, max: 100 },
  { key: "respiratory_rate", label: "Respiratory rate", unit: "breaths/min", step: "1", min: 4, max: 80 },
] as const;

export type RoomingBatch = {
  id: string;
  measured_at: string;
  recorded_at: string;
  measurements: Partial<Record<(typeof ROOMING_FIELDS)[number]["key"], number>>;
  method: "manual" | "device" | "mixed" | "unspecified";
  actor_role: string;
  actor_label: string | null;
};

export type RoomingRecord = {
  found: true;
  appointment_id: string;
  patient_id: string;
  patient_label: string;
  timezone: string | null;
  start_time: string | null;
  can_record: boolean;
  batches: RoomingBatch[];
};

export const ROOMING_METHODS = [
  { value: "unspecified", label: "Not specified" },
  { value: "manual", label: "Manual measurement" },
  { value: "device", label: "Device measurement" },
  { value: "mixed", label: "Manual and device measurements" },
] as const;
