import Link from "next/link";
import { SectionCard } from "@/components/ui/section-card";
import { progress, sectionOf, type Intake } from "./intake-data";
import { SECTION_KEYS, SECTION_META, STATUS_LABEL } from "./labels";
import { describeIntake, detailText, intakeHighlights } from "./summary";

/** Section list with progress, shared by the patient hub and staff-assisted intake. */
export function IntakeOverview({ intake, hrefFor, reviewHref }: { intake: Intake; hrefFor: (key: string) => string; reviewHref: string }) {
  const p = progress(intake);
  return (
    <SectionCard title="Sections" titleId="intake-sections" description={`${p.done} of ${p.total} answered. Save any time and come back.`}>
      <div
        role="progressbar" aria-label="Health history progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct}
        className="mb-4 h-2 overflow-hidden rounded-full bg-sunken"
      >
        <div className="h-full bg-accent" style={{ width: `${p.pct}%` }} />
      </div>
      <ol className="divide-y divide-line">
        {SECTION_KEYS.map((key, i) => {
          const status = sectionOf(intake, key)?.status ?? "not_started";
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="text-sm text-ink">
                <span className="mr-2 font-mono text-xs text-ink-3">{i + 1}</span>
                {SECTION_META[key].title}
                {SECTION_META[key].clinical && <span className="ml-1 text-xs text-ink-3">({SECTION_META[key].clinical})</span>}
              </span>
              <span className="flex items-center gap-3">
                <span className="text-xs text-ink-3">{STATUS_LABEL[status] ?? status}</span>
                <Link href={hrefFor(key)} className="min-h-11 content-center text-sm font-semibold text-accent-ink underline">
                  {status === "not_started" ? "Start" : "Edit"}
                  <span className="sr-only"> {SECTION_META[key].title}</span>
                </Link>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 border-t border-line pt-4">
        <Link href={reviewHref} className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-semibold text-accent-fg">
          Review and submit
        </Link>
      </div>
    </SectionCard>
  );
}

/** What was saved, section by section, in plain words. Used by review (patient and staff) and the Medical profile. */
export function IntakeReviewList({ intake, hrefFor }: { intake: Intake; hrefFor: (key: string) => string }) {
  return (
    <div className="divide-y divide-line">
      {describeIntake(intake).map((s) => {
        const title = SECTION_META[s.key].title;
        const empty = !s.answers.length && !s.items.length && !s.confirmed.length;
        return (
          <section key={s.key} aria-labelledby={`intake-${s.key}`} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`intake-${s.key}`} className="text-sm font-semibold text-ink">{title}</h3>
              <span className="flex items-baseline gap-3 text-sm">
                <span className="text-xs text-ink-3">{s.statusLabel}</span>
                <Link href={hrefFor(s.key)} className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline">
                  {s.status === "not_started" ? "Start" : "Edit"}<span className="sr-only"> {title}</span>
                </Link>
              </span>
            </div>
            {!empty && (
              <div className="space-y-2 text-sm">
                {s.answers.length > 0 && (
                  <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                    {s.answers.map((l) => (
                      <div key={l.label} className="contents">
                        <dt className="text-ink-3">{l.label}</dt>
                        <dd className="break-words text-ink">{l.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {s.items.length > 0 && (
                  <ul className="space-y-1.5">
                    {s.items.map((item, i) => (
                      <li key={i} className="rounded-[var(--radius-sm)] border border-line bg-sunken/40 px-3 py-2">
                        <p className="font-medium text-ink">{item.title}</p>
                        {item.details.length > 0 && (
                          <p className="break-words text-xs text-ink-2">
                            {detailText(item.details)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {s.confirmed.length > 0 && (
                  <p className="text-xs text-ink-2">
                    <span className="font-semibold text-ink">Confirmed by a clinician:</span> {s.confirmed.join(", ")}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Allergies, medicines and conditions in one line each, for the health overview and the Health Card. */
export function IntakeHighlights({ intake, omit = [] }: { intake: Intake; omit?: string[] }) {
  return (
    <dl className="space-y-2.5 text-sm">
      {intakeHighlights(intake)
        .filter((h) => !omit.includes(h.key))
        .map((h) => (
          <div key={h.key}>
            <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">{h.label}</dt>
            <dd className={`mt-0.5 break-words ${h.text ? "text-ink" : "text-ink-3"}`}>{h.text ?? "Not answered yet"}</dd>
          </div>
        ))}
    </dl>
  );
}
