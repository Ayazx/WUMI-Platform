import { appointmentTime } from "@/components/patient/appointment-time";
import { ROOMING_FIELDS, ROOMING_METHODS, type RoomingBatch } from "./measurements";

function dateTimeInZone(timestamp: string, timeZone?: string | null) {
  const local = appointmentTime(timestamp, timeZone ?? null);
  return local ? `${local.date} · ${local.time}` : "Time unavailable";
}

export function RoomingReadings({ batches, timeZone }: { batches: RoomingBatch[]; timeZone?: string | null }) {
  if (!batches.length) {
    return <p className="text-sm text-ink-2">No rooming vitals have been recorded for this appointment.</p>;
  }
  return (
    <ul aria-label="Rooming vitals" className="space-y-2">
      {batches.map((batch) => (
        <li key={batch.id} className="space-y-2 rounded-[var(--radius-sm)] border border-line bg-surface p-3">
          <p className="text-xs text-ink-2">
            Measured {dateTimeInZone(batch.measured_at, timeZone)}
            {" · "}{batch.actor_label || "Facility staff"}{" · "}{batch.actor_role.replaceAll("_", " ")}
          </p>
          <p className="text-xs text-ink-3">
            {ROOMING_METHODS.find((choice) => choice.value === batch.method)?.label ?? "Method not specified"}
            {" · "}Recorded {dateTimeInZone(batch.recorded_at, timeZone)}
          </p>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {ROOMING_FIELDS.map((field) => {
              const value = batch.measurements[field.key];
              return typeof value === "number" ? (
                <div key={field.key}>
                  <dt className="text-xs text-ink-2">{field.label}</dt>
                  <dd className="font-semibold tabular-nums text-ink">{value} {field.unit}</dd>
                </div>
              ) : null;
            })}
          </dl>
        </li>
      ))}
    </ul>
  );
}
