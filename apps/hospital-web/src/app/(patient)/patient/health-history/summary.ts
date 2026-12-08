/**
 * Turns saved intake answers into plain-language lines for the patient to read back: the full
 * Medical profile, the review step, and the short summaries on the health overview and Health Card.
 * Pure functions, no I/O, so scripts/health-history-summary.test.mjs can run them.
 */
import type { Intake, SectionState } from "./intake-data.ts";
import { fieldLabel, SECTION_KEYS, STATUS_LABEL, valueLabel, type IntakeSection } from "./labels.ts";
import { INTAKE_SCHEMA } from "./schema.ts";

type Spec = { type: string };
type ItemSpec = { key_field?: string; fields: Record<string, Spec>; variants?: Record<string, Record<string, Spec>> };
type Row = Record<string, unknown>;

export type Line = { label: string; value: string };
export type ItemSummary = { title: string; details: Line[] };
export type SectionSummary = {
  key: IntakeSection;
  status: string;
  statusLabel: string;
  answers: Line[];
  items: ItemSummary[];
  confirmed: string[];
};

const HIDDEN = new Set(["id", "code_system", "code_code"]);
/** Fields that name an item, best first. The relationship prefixes family entries ("Mother · Diabetes"). */
const NAME_FIELDS = ["display", "condition_key", "vaccine_key", "need_type", "kind"];

const blank = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

function format(value: unknown, spec: Spec | undefined): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((v) => valueLabel(String(v))).join(", ");
  if (spec?.type === "enum") return valueLabel(String(value));
  return String(value);
}

function lines(row: Row, specs: Record<string, Spec>, skip: Set<string>): Line[] {
  // Saved payloads come back from jsonb with keys re-sorted; read back in the form's order.
  const order = Object.keys(specs);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  return Object.entries(row)
    .sort(([a], [b]) => rank(a) - rank(b))
    .filter(([k, v]) => !HIDDEN.has(k) && !skip.has(k) && !blank(v))
    // Form hints such as "(for example 500 mg)" or "(optional)" are noise when reading back.
    .map(([k, v]) => ({ label: fieldLabel(k).replace(/\s*\((for example|optional)[^)]*\)/, ""), value: format(v, specs[k]) }));
}

/** "Strength: 500 mg · Is it under control? Yes" */
export const detailText = (details: Line[]) =>
  details.map((d) => `${d.label}${d.label.endsWith("?") ? "" : ":"} ${d.value}`).join(" · ");

export function describeItem(section: IntakeSection, row: Row): ItemSummary {
  const spec = (INTAKE_SCHEMA[section] as { items?: ItemSpec }).items;
  if (!spec) return { title: "", details: [] };
  const keyField = spec.key_field;
  const specs = { ...spec.fields, ...(keyField ? spec.variants?.[String(row[keyField])] : undefined) };
  if (keyField) {
    return { title: valueLabel(String(row[keyField])), details: lines(row, specs, new Set([keyField])) };
  }
  const nameField = NAME_FIELDS.find((f) => !blank(row[f]) && row[f] !== "other") ?? NAME_FIELDS.find((f) => !blank(row[f]));
  // The coded keys only restate the name; kind and need_type still add detail when a name was typed.
  const used = new Set(NAME_FIELDS.filter((f) => f === nameField || row[f] === "other" || f === "condition_key" || f === "vaccine_key"));
  let title = nameField ? format(row[nameField], specs[nameField]) : "Entry";
  if (!blank(row.relationship)) {
    title = `${valueLabel(String(row.relationship))} · ${title}`;
    used.add("relationship");
  }
  return { title, details: lines(row, specs, used) };
}

/** Keyed sections (habits, women's health) list their rows in the form's order, not storage order. */
function inFormOrder(section: IntakeSection, items: Row[]): Row[] {
  const spec = (INTAKE_SCHEMA[section] as { items?: ItemSpec & { fields: Record<string, { values?: readonly string[] }> } }).items;
  const keyField = spec?.key_field;
  const values = keyField ? spec?.fields[keyField]?.values : undefined;
  if (!keyField || !values) return items;
  const rank = (r: Row) => { const i = values.indexOf(String(r[keyField])); return i < 0 ? values.length : i; };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export function describeSection(key: IntakeSection, state: SectionState | undefined): SectionSummary {
  const status = state?.status ?? "not_started";
  const answers = state?.payload.answers ?? {};
  const specs = (INTAKE_SCHEMA[key] as { answers: Record<string, Spec> }).answers;
  // "Yes, I'll list them" adds nothing once the list is shown.
  const skip = new Set(answers.status === "has_items" ? ["status"] : []);
  if (key === "emergency_contact" && answers.none !== true) skip.add("none");
  return {
    key,
    status,
    statusLabel: STATUS_LABEL[status] ?? status,
    answers: lines(answers, specs, skip),
    items: inFormOrder(key, state?.payload.items ?? []).map((row) => describeItem(key, row)),
    confirmed: (state?.locked_items ?? []).map((l) => l.summary).filter(Boolean),
  };
}

export const describeIntake = (intake: Intake) =>
  SECTION_KEYS.map((key) => describeSection(key, intake.sections.find((s) => s.key === key)));

/**
 * One line each for allergies, medicines and conditions, for the overview and the Health Card.
 * Null when the section has no answer yet. Conditions the patient asked to protect are not named.
 */
export function intakeHighlights(intake: Intake): { key: IntakeSection; label: string; text: string | null }[] {
  const pick = (key: IntakeSection, label: string) => {
    const s = intake.sections.find((x) => x.key === key);
    const out = (text: string | null) => ({ key, label, text });
    if (!s) return out(null);
    if (s.status === "skipped" || s.status === "declined") return out(STATUS_LABEL[s.status]);
    if (key === "conditions" && s.payload.answers?.protect === true) return out("Protected in your Vault");
    const names = [
      ...(s.payload.items ?? []).map((row) => describeItem(key, row).title),
      ...(s.locked_items ?? []).map((l) => l.summary),
    ].filter(Boolean);
    if (names.length) return out(names.join(", "));
    const status = s.payload.answers?.status;
    if (typeof status === "string" && status !== "has_items") return out(valueLabel(status));
    return out(s.status === "not_started" ? null : (STATUS_LABEL[s.status] ?? s.status));
  };
  return [pick("allergies", "Allergies"), pick("medications", "Medicines"), pick("conditions", "Health conditions")];
}
