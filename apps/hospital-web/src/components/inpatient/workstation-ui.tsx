import Link from "next/link";
import type { ReactNode } from "react";
import { Banner } from "@/components/ui/banner";
import { hospitalPaths, type Workstation, type WorkstationStay, writeDateTime } from "@/app/(shell)/operations/inpatient/workstation";

export const field = "grid min-w-0 gap-1.5 text-sm font-medium text-ink";
export const control = "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
export const primary = "min-h-11 w-fit rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
export const secondary = "min-h-11 w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-4 py-2 text-sm font-semibold text-ink";
export const linkStyle = "text-sm font-semibold text-accent-ink underline underline-offset-4";
export const frame = "min-w-0 space-y-3 rounded-[var(--radius-sm)] border border-line p-4";
export const disclosure = "cursor-pointer py-2 text-sm font-semibold text-ink";

export function HospitalNav({ work, current, bedAccess }: {
  work: Workstation | null; current: keyof typeof hospitalPaths; bedAccess?: boolean;
}) {
  const links = [
    ["home", "Beds and admissions", bedAccess || work?.operate],
    ["ed", "Emergency triage", work?.ed],
    ["mar", "MAR and discharge", work?.mar || work?.operate || work?.transfer],
    ["handover", "Nursing handover", work?.handover],
  ] as const;
  const available = links.filter((entry) => entry[0] === current || entry[2]);
  return <nav aria-label="Hospital workstations" className="flex flex-wrap gap-2">
    {available.map(([key, label]) => <Link key={key} href={hospitalPaths[key]}
      aria-current={key === current ? "page" : undefined}
      className={`inline-flex items-center ${key === current ? primary : secondary}`}>{label}</Link>)}
  </nav>;
}

export function StayPicker({ stays, current, section }: {
  stays: WorkstationStay[]; current?: WorkstationStay; section: "mar" | "handover";
}) {
  if (!stays.length) return <Banner tone="warn">There are no active stays in scope at this hospital.</Banner>;
  return <div className="space-y-2">
    {current && <p className="text-sm text-ink-2">
      {current.ward} · {current.bed_label} · Patient {current.patient_app_id} · Admitted {writeDateTime(current.admitted_at)}
    </p>}
    <form method="get" action={hospitalPaths[section]} className="flex flex-wrap items-end gap-2">
      <label className={field}>Inpatient stay
        <select name="stay" className={control} defaultValue={current?.id ?? ""} required>
          <option value="">Select a patient and bed</option>
          {stays.map(s => <option key={s.id} value={s.id}>{s.ward} · {s.bed_label} · {s.patient_app_id}</option>)}
        </select>
      </label>
      <button className={secondary} type="submit">Open stay</button>
    </form>
  </div>;
}

export function TextField({ name, label, multiline, required = true, maximum = 2000, initial }: {
  name: string; label: string; multiline?: boolean; required?: boolean; maximum?: number; initial?: string;
}) {
  const props = { name, className: control, required, maxLength: maximum, defaultValue: initial };
  return <label className={field}>{label}
    {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
  </label>;
}

export function Confirmation({ name, children, required = true }: { name: string; children: ReactNode; required?: boolean }) {
  return <label className="flex min-h-8 items-start gap-2 text-sm font-medium text-ink">
    <input className="mt-0.5 size-5 shrink-0" name={name} type="checkbox" required={required} />
    <span>{children}</span>
  </label>;
}
