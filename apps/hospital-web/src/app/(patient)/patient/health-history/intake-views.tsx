import Link from "next/link";
import { SectionCard } from "@/components/ui/section-card";
import { progress, sectionOf, type Intake } from "./intake-data";
import { SECTION_KEYS, SECTION_META, STATUS_LABEL, valueLabel } from "./labels";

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

/** What was saved, section by section. Counts and choices only; the patient sees their own words on each section page. */
export function IntakeReviewList({ intake, hrefFor }: { intake: Intake; hrefFor: (key: string) => string }) {
  return (
    <dl className="divide-y divide-line">
      {SECTION_KEYS.map((key) => {
        const s = sectionOf(intake, key);
        const items = (s?.payload.items?.length ?? 0) + (s?.locked_items.length ?? 0);
        const status = s?.payload.answers?.status;
        return (
          <div key={key} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
            <dt className="text-sm font-medium text-ink">{SECTION_META[key].title}</dt>
            <dd className="flex items-baseline gap-3 text-sm text-ink-2">
              <span>
                {STATUS_LABEL[s?.status ?? "not_started"]}
                {typeof status === "string" && status !== "has_items" ? ` · ${valueLabel(status)}` : ""}
                {items ? ` · ${items} ${items === 1 ? "entry" : "entries"}` : ""}
              </span>
              <Link href={hrefFor(key)} className="text-accent-ink underline">
                Edit<span className="sr-only"> {SECTION_META[key].title}</span>
              </Link>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
