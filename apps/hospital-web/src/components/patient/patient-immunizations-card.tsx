import { BellRing, ShieldCheck } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  IMMUNIZATION_SITE_LABELS,
  type ImmunizationRecord,
} from "@/components/immunizations-panel";

type PatientImmunizationsCardProps = {
  immunizations: ImmunizationRecord[];
};

/** Patient-facing Immunization Passport for /patient/records. Read-only; prints cleanly. */
export function PatientImmunizationsCard({ immunizations }: PatientImmunizationsCardProps) {
  const verified = immunizations.filter((i) => i.status === "completed");
  const alerts = verified.filter((i) => i.is_overdue || i.is_due_soon);

  return (
    <MotionEnter>
      <section
        aria-labelledby="immunization-passport-title"
        className="break-inside-avoid rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] print:border-line-strong print:shadow-none"
      >
        <div className="flex items-center gap-3">
          <WumiLogo variant="mark" size="xs" decorative />
          <div>
            <h2 id="immunization-passport-title" className="text-sm font-semibold text-ink">
              Immunization passport
            </h2>
            <p className="text-xs text-ink-3">Verified WHO/EPI records from your care team</p>
          </div>
        </div>

        {alerts.length > 0 && (
          <ul className="mt-4 space-y-2">
            {alerts.map((i) => (
              <li
                key={`alert-${i.id}`}
                className={`flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs ${
                  i.is_overdue
                    ? "border-danger/45 bg-danger-surface text-danger"
                    : "border-warn/35 bg-warn-surface text-warn"
                }`}
              >
                <BellRing className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {i.is_overdue ? "Booster overdue" : "Booster due soon"}: {i.vaccine_name}
                  {i.next_due_date ? (
                    <span className="font-mono tabular-nums"> (due {i.next_due_date})</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}

        {verified.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">
            No immunizations are on your passport yet. Your care team records doses here after they are given.
          </p>
        ) : (
          <ol className="mt-4 space-y-3">
            {verified.map((imm) => (
              <li
                key={imm.id}
                className="rounded-[var(--radius-md)] border border-line bg-sunken p-4 print:break-inside-avoid"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink">{imm.vaccine_name}</h3>
                    <p className="mt-0.5 text-xs text-ink-3">
                      Dose {imm.dose_number}
                      {imm.facility_name ? ` · ${imm.facility_name}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2 py-0.5 text-[10px] font-semibold text-success">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Verified
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-ink-3">Date given</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-ink">{imm.administered_on}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">Vaccine code</dt>
                    <dd className="mt-0.5 font-mono text-ink-2">{imm.vaccine_code}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">Site</dt>
                    <dd className="mt-0.5 text-ink-2">
                      {imm.site ? IMMUNIZATION_SITE_LABELS[imm.site] : "Not recorded"}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        )}
      </section>
    </MotionEnter>
  );
}

