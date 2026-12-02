import { CalendarClock, TriangleAlert } from "lucide-react";
import { PrintButton } from "@/components/print-button";

export type ImmunizationSite =
  | "left_deltoid"
  | "right_deltoid"
  | "left_thigh"
  | "right_thigh"
  | "oral"
  | "other";

export const IMMUNIZATION_SITE_LABELS: Record<ImmunizationSite, string> = {
  left_deltoid: "Left deltoid",
  right_deltoid: "Right deltoid",
  left_thigh: "Left thigh",
  right_thigh: "Right thigh",
  oral: "Oral",
  other: "Other",
};

/** Shape returned by api_list_patient_immunizations (migration 0218). */
export type ImmunizationRecord = {
  id: string;
  patient_id: string;
  facility_id: string;
  facility_name: string | null;
  recorded_by_name: string | null;
  vaccine_code: string;
  vaccine_name: string;
  dose_number: number;
  administered_on: string;
  lot_number: string | null;
  site: ImmunizationSite | null;
  next_due_date: string | null;
  notes: string | null;
  status: "completed" | "entered-in-error";
  is_due_soon: boolean;
  is_overdue: boolean;
  created_at: string;
};

type ImmunizationsPanelProps = {
  immunizations: ImmunizationRecord[];
};

export function ImmunizationsPanel({ immunizations }: ImmunizationsPanelProps) {
  return (
    <section
      aria-labelledby="immunizations-panel-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] print:border-0 print:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="immunizations-panel-title" className="text-sm font-semibold text-ink">
            Immunization history
          </h2>
          <p className="text-xs text-ink-3">WHO/EPI vaccine codes (CVX)</p>
        </div>
        <div className="print:hidden">
          <PrintButton label="Print immunization record" />
        </div>
      </div>

      {immunizations.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">
          No immunizations recorded yet. Staff can record a dose from this patient&apos;s page.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {immunizations.map((imm) => (
            <li key={imm.id}>
              <article
                aria-labelledby={`immunization-${imm.id}-title`}
                className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 id={`immunization-${imm.id}-title`} className="text-sm font-semibold text-ink">
                      {imm.vaccine_name}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2 py-0.5 text-[10px] font-semibold text-accent-ink">
                        Dose {imm.dose_number}
                      </span>
                      <code className="rounded-[var(--radius-sm)] border border-line-strong px-1.5 py-0.5 font-mono text-[10px] text-ink-2">
                        {imm.vaccine_code}
                      </code>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {imm.status !== "completed" && (
                      <span className="rounded-[var(--radius-sm)] border border-line-strong px-2 py-0.5 text-[10px] font-semibold text-ink-3">
                        Entered in error
                      </span>
                    )}
                    {imm.is_overdue && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2 py-0.5 text-[10px] font-semibold text-danger">
                        <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                        Booster overdue
                      </span>
                    )}
                    {!imm.is_overdue && imm.is_due_soon && (
                      <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 text-[10px] font-semibold text-warn">
                        <CalendarClock className="h-3 w-3" aria-hidden="true" />
                        Due soon
                      </span>
                    )}
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-ink-3">Administered</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-ink">{imm.administered_on}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">Lot</dt>
                    <dd className="mt-0.5 font-mono text-ink-2">{imm.lot_number ?? "Not recorded"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">Site</dt>
                    <dd className="mt-0.5 text-ink-2">
                      {imm.site ? IMMUNIZATION_SITE_LABELS[imm.site] : "Not recorded"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">Next due</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-ink-2">
                      {imm.next_due_date ?? "None"}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-xs text-ink-3">
                  Recorded by {imm.recorded_by_name ?? "care team"}
                  {imm.facility_name ? ` · ${imm.facility_name}` : ""}
                </p>
                {imm.notes && <p className="mt-2 text-xs text-ink-2">{imm.notes}</p>}
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

