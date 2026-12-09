"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { saveIntakeSection, searchIntakeCodes, skipIntakeSection, type CodeHit } from "./actions";
import type { LockedItem } from "./intake-data";
import { fieldLabel, SECTION_META, valueLabel, type IntakeSection } from "./labels";
import { INTAKE_SCHEMA, validateSection } from "./schema";

type Spec = { type: string; values?: readonly string[]; min?: number; max?: number; required?: boolean };
type Row = Record<string, unknown>;
type ItemSpec = { max: number; key_field?: string; fields: Record<string, Spec>; variants?: Record<string, Record<string, Spec>> };

/** Code list searched for the free-text "display" field, per section. Other sections are describe-only. */
const SEARCH_SYSTEM: Partial<Record<IntakeSection, string>> = {
  allergies: "urn:wumi:allergen",
  medications: "urn:wumi:formulary",
  conditions: "http://hl7.org/fhir/sid/icd-10",
  family_history: "http://hl7.org/fhir/sid/icd-10",
};
const HIDDEN = new Set(["id", "code_system", "code_code"]);
const NOT_ANSWERED = new Set(["", "unknown", "prefer_not_to_say", "never"]);
const inputClass =
  "mt-1 block w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const blank = (v: unknown) => v === undefined || v === null || v === "";

function clean(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => !blank(v) && !(Array.isArray(v) && v.length === 0)));
}

/** Hide follow-up questions whose trigger answer is not given, so the payload never carries them. */
function visible(section: IntakeSection, field: string, row: Row, answers: Row): boolean {
  if (section === "emergency_contact" && field !== "none") return answers.none !== true;
  if (section === "access_needs" && field === "interpreter_language") return answers.interpreter_needed === "yes";
  if (section === "conditions" && field === "treatment_completed") return row.condition_key === "tuberculosis";
  if (section === "vaccinations") {
    if (field === "administered_on") return row.date_precision === "day";
    if (field === "year") return row.date_precision === "year";
    if (field === "display") return row.vaccine_key === "other";
  }
  if (section === "womens_health" && field.startsWith("value_")) return row.status === "answered";
  if (section === "lifestyle" && !["item_key", "answer", "note"].includes(field)) return !NOT_ANSWERED.has(String(row.answer ?? ""));
  return true;
}

type FieldProps = { id: string; name: string; spec: Spec; value: unknown; invalid: boolean; onChange: (v: unknown) => void };

/** Says what a valid answer looks like, per schema type, instead of a bare "check this". */
const FIX_HINT: Record<string, (spec: Spec) => string> = {
  phone: () => "Enter a phone number with at least 7 digits, for example 0300 1234567.",
  past_date: () => "Enter a date that is not in the future.",
  recent_date: () => "Enter a date within the last 12 months.",
  year: () => "Enter a year between 1900 and this year.",
  int: (spec) => `Enter a whole number from ${spec.min ?? 0} to ${spec.max ?? 0}.`,
  text: (spec) => `Keep this answer under ${spec.max ?? 0} characters.`,
};

// aria-invalid alone left a radio group (e.g. allergy Type) looking fine under the "needs a look" banner.
function Field(props: FieldProps) {
  return (
    <div>
      <FieldControl {...props} />
      {props.invalid && (
        <p className="mt-1 text-sm font-medium text-danger">
          {blank(props.value) ? "This answer is needed." : (FIX_HINT[props.spec.type]?.(props.spec) ?? "Check this answer.")}
        </p>
      )}
    </div>
  );
}

function FieldControl({ id, name, spec, value, invalid, onChange }: FieldProps) {
  const label = (
    <span className="text-sm font-medium text-ink">
      {fieldLabel(name)}
      {spec.required && <span className="sr-only"> (required)</span>}
    </span>
  );
  const common = { id, "aria-invalid": invalid || undefined };
  switch (spec.type) {
    case "bool":
      return (
        <label className="flex items-start gap-2 text-sm text-ink">
          <input {...common} type="checkbox" className="mt-0.5 h-4 w-4" checked={value === true}
            onChange={(e) => onChange(e.target.checked ? true : undefined)} />
          {fieldLabel(name)}
        </label>
      );
    case "enum": {
      const values = spec.values ?? [];
      if (values.length <= 6) {
        return (
          <fieldset {...common} className="min-w-0">
            <legend className="text-sm font-medium text-ink">{fieldLabel(name)}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {values.map((v) => (
                <label key={v} className="flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-line px-3 py-2 text-sm text-ink-2 has-[:checked]:border-accent has-[:checked]:text-ink">
                  <input type="radio" name={id} value={v} checked={value === v} onChange={() => onChange(v)} />
                  {valueLabel(v)}
                </label>
              ))}
              {!spec.required && !blank(value) && (
                <Button type="button" variant="ghost" onClick={() => onChange(undefined)}>Clear</Button>
              )}
            </div>
          </fieldset>
        );
      }
      return (
        <label className="block">
          {label}
          <select {...common} className={inputClass} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || undefined)}>
            <option value="">Choose…</option>
            {values.map((v) => <option key={v} value={v}>{valueLabel(v)}</option>)}
          </select>
        </label>
      );
    }
    case "enum_array": {
      const chosen = Array.isArray(value) ? (value as string[]) : [];
      return (
        <fieldset {...common} className="min-w-0">
          <legend className="text-sm font-medium text-ink">{fieldLabel(name)}</legend>
          <div className="mt-1 grid gap-1 sm:grid-cols-2">
            {(spec.values ?? []).map((v) => (
              <label key={v} className="flex min-h-11 items-center gap-2 text-sm text-ink-2">
                <input type="checkbox" checked={chosen.includes(v)}
                  onChange={(e) => onChange(e.target.checked ? [...chosen, v] : chosen.filter((c) => c !== v))} />
                {valueLabel(v)}
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    case "int":
    case "year":
      return (
        <label className="block">
          {label}
          <input {...common} type="number" inputMode="numeric" className={inputClass}
            min={spec.type === "year" ? 1900 : spec.min} max={spec.type === "year" ? new Date().getFullYear() : spec.max}
            value={typeof value === "number" ? value : ""}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
        </label>
      );
    case "past_date":
    case "recent_date":
      return (
        <label className="block">
          {label}
          <input {...common} type="date" className={inputClass} value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value || undefined)} />
        </label>
      );
    default: {
      const long = name === "note";
      const Tag = long ? "textarea" : "input";
      return (
        <label className="block">
          {label}
          <Tag {...common} className={inputClass} maxLength={spec.max} rows={long ? 2 : undefined}
            type={spec.type === "phone" ? "tel" : undefined} autoComplete={spec.type === "phone" ? "tel" : "off"}
            value={String(value ?? "")} onChange={(e) => onChange(e.target.value || undefined)} />
        </label>
      );
    }
  }
}

/** Search the code list, or describe it in words. A described entry is stored uncoded and flagged for a clinician. */
function CodedName({
  id, system, row, invalid, onChange,
}: { id: string; system?: string; row: Row; invalid: boolean; onChange: (patch: Row) => void }) {
  const [hits, setHits] = useState<CodeHit[]>([]);
  const [query, setQuery] = useState("");
  const listId = useId();
  useEffect(() => {
    if (!system || query.trim().length < 2) return;
    let live = true; // a slower earlier search must not replace the newest matches
    const t = setTimeout(() => {
      searchIntakeCodes(system, query).then((h) => live && setHits(h), () => live && setHits([]));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [system, query]);
  const coded = !blank(row.code_code);
  return (
    <div>
      <label className="block">
        <span className="text-sm font-medium text-ink">{fieldLabel("display")}</span>
        <input id={id} aria-invalid={invalid || undefined} aria-describedby={`${listId}-hint`} className={inputClass} maxLength={200} autoComplete="off"
          value={String(row.display ?? "")}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim().length < 2) setHits([]);
            onChange({ display: e.target.value || undefined, code_system: undefined, code_code: undefined });
          }} />
      </label>
      {invalid && (
        <p className="mt-1 text-sm font-medium text-danger">
          {system ? "Pick a match from the list, or describe it in your own words." : "Describe it in your own words."}
        </p>
      )}
      <p id={`${listId}-hint`} className="mt-1 text-xs text-ink-3">
        {coded
          ? `Matched to the list: ${String(row.display)}`
          : system
            ? "Start typing to search the list. Can't find it? Describe it in your own words; a clinician will match it."
            : "Describe it in your own words; a clinician will match it."}
      </p>
      {system && hits.length > 0 && !coded && (
        <ul id={listId} className="mt-1 divide-y divide-line rounded-[var(--radius-sm)] border border-line" aria-label="Matches from the list">
          {hits.map((h) => (
            <li key={`${h.system}|${h.code}`}>
              <button type="button" className="block min-h-11 w-full px-3 py-2 text-left text-sm text-ink hover:bg-band"
                onClick={() => {
                  onChange({ display: h.display, code_system: h.system, code_code: h.code });
                  setHits([]);
                }}>
                {h.display}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">{system && !coded && query.trim().length >= 2 ? `${hits.length} matches` : ""}</p>
    </div>
  );
}

export function SectionForm(props: {
  section: IntakeSection;
  patientId: string | null;
  baseVersion: number;
  answers: Row;
  items: Row[];
  locked: LockedItem[];
  nextHref: string;
  hubHref: string;
  documentsHref?: string;
}) {
  const { section } = props;
  const spec = INTAKE_SCHEMA[section] as unknown as { answers: Record<string, Spec>; items?: ItemSpec };
  const itemSpec = spec.items;
  const keyField = itemSpec?.key_field;
  const router = useRouter();
  const [answers, setAnswers] = useState<Row>(props.answers);
  const [items, setItems] = useState<Row[]>(props.items);
  const [error, setError] = useState<{ text: string; path?: string } | null>(null);
  const [pending, start] = useTransition();
  const requestId = useRef<string>("");
  const errorRef = useRef<HTMLDivElement>(null);
  const formId = useId();
  const fid = (path: string) => `${formId}-${path.replace(/[^a-z0-9_]/gi, "-")}`;

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const listGated = Boolean(spec.answers.status?.values?.includes("has_items"));
  const showItems = Boolean(itemSpec) && (keyField ? section !== "womens_health" || answers.applicable === "yes" : !listGated || answers.status === "has_items");

  function rowFields(row: Row): Record<string, Spec> {
    const key = keyField ? String(row[keyField] ?? "") : "";
    return { ...(itemSpec?.fields ?? {}), ...(itemSpec?.variants?.[key] ?? {}) };
  }

  function buildPayload(complete: boolean) {
    const a = clean(Object.fromEntries(Object.entries(answers).filter(([k]) => visible(section, k, {}, answers))));
    const out: Row = { answers: a, complete };
    if (itemSpec) {
      const kept = showItems
        ? (keyField ? keyedRows : items)
            .filter((r) => !keyField || !blank(r[section === "lifestyle" ? "answer" : "status"]))
            .map((r) => clean(Object.fromEntries(Object.entries(r).filter(([k]) => visible(section, k, r, answers)))))
            // A condition picked from the short list names itself; the patient need not type it again.
            .map((r) => (blank(r.display) && !blank(r.condition_key) && r.condition_key !== "other"
              ? { ...r, display: valueLabel(String(r.condition_key)) }
              : r))
        : [];
      out.items = kept;
    }
    return out;
  }

  /** Keyed sections send only answered rows; map a payload index back to the row on screen. */
  function formPath(path: string, payload: Row): string {
    const m = keyField ? /^items\[(\d+)\]/.exec(path) : null;
    if (!m || !keyField) return path;
    const key = (payload.items as Row[])[Number(m[1])]?.[keyField];
    return path.replace(m[0], `items[${keyedRows.findIndex((r) => r[keyField] === key)}]`);
  }

  function newRequestId() {
    requestId.current = crypto.randomUUID();
  }

  function save(complete: boolean) {
    setError(null);
    const payload = buildPayload(complete);
    const check = validateSection(section, payload);
    if (!check.ok) {
      setError({ text: "Some answers need a look before saving.", path: formPath(check.path, payload) });
      return;
    }
    if (!requestId.current) newRequestId();
    start(async () => {
      try {
        const res = await saveIntakeSection({
          patientId: props.patientId, section, payload, baseVersion: props.baseVersion, requestId: requestId.current,
        });
        newRequestId();
        if (!res.ok) {
          setError({ text: res.error, path: res.path && formPath(res.path, payload) });
          return;
        }
        router.push(complete ? props.nextHref : props.hubHref);
      } catch {
        // Network failure: keep the same request id so a retry cannot save twice.
        setError({ text: "We could not reach the server. Your answers are still on this page; try again." });
      }
    });
  }

  function skip(status: "skipped" | "declined") {
    setError(null);
    start(async () => {
      const res = await skipIntakeSection({ patientId: props.patientId, section, status, requestId: crypto.randomUUID() });
      if (!res.ok) setError({ text: res.error });
      else router.push(props.nextHref);
    });
  }

  const keyedRows: Row[] = keyField
    ? ((itemSpec?.fields[keyField]?.values ?? []) as readonly string[]).map(
        (k) => items.find((r) => r[keyField] === k) ?? { [keyField]: k },
      )
    : items;

  function updateRow(index: number, patch: Row) {
    if (keyField) {
      const key = keyedRows[index][keyField];
      const merged = { ...keyedRows[index], ...patch };
      setItems((prev) => [...prev.filter((r) => r[keyField] !== key), merged]);
    } else {
      setItems((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    }
  }

  const meta = SECTION_META[section];
  const system = SEARCH_SYSTEM[section];
  const conflict = error?.text.includes("(version_conflict)");

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(true); }} noValidate>
      {error && (
        <div ref={errorRef} tabIndex={-1}>
          <Banner tone="warn">
            <span>{error.text}</span>
            {error.path && (
              <>
                {" "}
                <a className="underline" href={`#${fid(error.path)}`}>Go to the answer that needs a change</a>
              </>
            )}
            {conflict && (
              <>
                {" "}
                <button type="button" className="underline" onClick={() => router.refresh()}>Load the latest answers</button>
              </>
            )}
          </Banner>
        </div>
      )}

      {props.locked.length > 0 && (
        <div className="rounded-[var(--radius-md)] border border-line bg-band/50 p-4">
          <h3 className="text-sm font-semibold text-ink">Already on your record</h3>
          <p className="mt-0.5 text-xs text-ink-3">Reviewed by your care team or protected in your Vault. Ask your clinic to change these.</p>
          <ul className="mt-2 space-y-1 text-sm text-ink-2">
            {props.locked.map((l) => (
              <li key={l.row_id}>
                {l.summary} <span className="text-xs text-ink-3">· {l.protected ? "Protected" : valueLabel(l.verification_status)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {section === "documents" && props.documentsHref && (
        <p className="text-sm text-ink-2">
          <Link className="font-semibold text-accent-ink underline" href={props.documentsHref}>See reports already on your record</Link>
        </p>
      )}

      {Object.entries(spec.answers).map(([name, s]) =>
        visible(section, name, {}, answers) ? (
          <Field key={name} id={fid(`answers.${name}`)} name={name} spec={s} value={answers[name]}
            invalid={error?.path === `answers.${name}`}
            onChange={(v) => setAnswers((prev) => ({ ...prev, [name]: v }))} />
        ) : null,
      )}

      {showItems && itemSpec && (
        <div className="space-y-3">
          {keyedRows.map((row, i) => {
            const fields = rowFields(row);
            return (
              <fieldset key={keyField ? String(row[keyField]) : String(row.id ?? i)} className="min-w-0 space-y-3 rounded-[var(--radius-md)] border border-line p-4">
                <legend className="px-1 text-sm font-semibold text-ink">
                  {keyField ? valueLabel(String(row[keyField])) : `${meta.title} ${i + 1}`}
                </legend>
                {Object.entries(fields).map(([name, s]) => {
                  if (HIDDEN.has(name) || name === keyField || !visible(section, name, row, answers)) return null;
                  const path = `items[${i}].${name}`;
                  if (name === "display" && "code_code" in fields) {
                    return <CodedName key={name} id={fid(path)} system={system} row={row} invalid={error?.path === path}
                      onChange={(patch) => updateRow(i, patch)} />;
                  }
                  return <Field key={name} id={fid(path)} name={name} spec={s} value={row[name]} invalid={error?.path === path}
                    onChange={(v) => updateRow(i, { [name]: v })} />;
                })}
                {!keyField && (
                  <Button type="button" variant="danger" onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                )}
              </fieldset>
            );
          })}
          {!keyField && (
            <Button type="button" disabled={items.length >= itemSpec.max} onClick={() => setItems((prev) => [...prev, {}])}>
              Add {items.length ? "another" : "one"}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button type="submit" variant="primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? "Saving…" : "Save and continue"}
        </Button>
        <Button type="button" disabled={pending} onClick={() => save(false)}>Save and finish later</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => skip("skipped")}>Skip for now</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => skip("declined")}>Prefer not to answer this section</Button>
      </div>
    </form>
  );
}
