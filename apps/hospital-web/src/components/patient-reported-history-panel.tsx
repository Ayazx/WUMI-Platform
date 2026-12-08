import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { publicErrorCode } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { fieldLabel, SECTION_META, valueLabel, type IntakeSection } from "@/app/(patient)/patient/health-history/labels";

/**
 * Wave 13 · Track 2 — "Patient-reported history" for the visit and the chart.
 * Read-only summary of what the patient told us, grouped by section, with Confirm / Correct /
 * Not relevant. Confirming copies the fact into a clinician-asserted row; the patient's own row
 * is never edited. Renders nothing for users without chart access.
 */

type Item = {
  table: string;
  row_id: string;
  summary: string;
  verification_status: string;
  protected?: boolean;
  new_since_last_visit?: boolean;
  confirmed_by?: string;
  confirmed_at?: string;
  corrected_to?: string;
};
type Section = { key: string; answers?: Record<string, unknown>; items: Item[] };
// wave13:integration — T5 symptom summaries the patient shared with a visit here (…0265, read via …0268).
type SymptomSummary = {
  session_id: string;
  appointment_start?: string;
  shared_at?: string;
  category_label?: string;
  urgency?: string;
  specialty_codes?: string[];
  answers?: Record<string, unknown>;
};
const URGENCY_LABEL: Record<string, string> = {
  emergency: "Emergency",
  urgent_same_day: "Same day",
  soon_within_week: "Within a week",
  routine: "Routine",
  self_care_information: "Self-care information",
};

// Short clinician labels for the symptom navigator's question bank (authz.symptom_question_bank).
const SYMPTOM_FIELDS: [key: string, label: string, values?: Record<string, string>][] = [
  ["age_band", "Age", { child_under_5: "under 5", child_5_12: "5 to 12", teen_13_17: "13 to 17", adult_18_64: "18 to 64", older_65_plus: "65 or older" }],
  ["sex", "Sex"],
  ["pregnant", "Could be pregnant"],
  ["duration", "Going on for", { today: "started today", days_1_3: "1 to 3 days", days_4_7: "4 to 7 days", weeks_1_4: "1 to 4 weeks", over_1_month: "more than a month" }],
  ["severity", "Severity now (0 to 10)"],
  ["fever", "Fever"],
];

function symptomAnswerLines(answers: Record<string, unknown> = {}): string[] {
  return SYMPTOM_FIELDS.filter(([k]) => answers[k] !== undefined && answers[k] !== null && answers[k] !== "").map(
    ([k, label, values]) => `${label}: ${values?.[String(answers[k])] ?? valueLabel(String(answers[k]))}`,
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RETURN_RE = /^\/(visits|patients)\/[0-9a-f-]{36}(\?visit=[0-9a-f-]{36})?$/i;
const ACTIONS = ["confirm", "refute"] as const;

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" }) : "");

async function backTo(): Promise<string> {
  const ref = (await headers()).get("referer");
  try {
    const u = ref ? new URL(ref) : null;
    const path = u ? `${u.pathname}${u.search}` : "";
    return RETURN_RE.test(path) ? path : "/worklist";
  } catch {
    return "/worklist";
  }
}

async function reconcileReportedFact(formData: FormData) {
  "use server";
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  const action = get("action");
  const rowId = get("row_id");
  const requestId = get("request_id");
  const back = await backTo();
  const correction: Record<string, string> = {};
  if (get("display")) correction.display = get("display").slice(0, 200);
  if (/^\d{4}-\d{2}-\d{2}$/.test(get("administered_on"))) correction.administered_on = get("administered_on");

  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  let code: string | null = null;
  if (!facility || !UUID_RE.test(rowId) || !UUID_RE.test(requestId) || !(ACTIONS as readonly string[]).includes(action)) {
    code = "invalid_argument";
  } else {
    const { error } = await supabase.rpc("api_reconcile_reported_fact", {
      p_table: get("table"),
      p_row_id: rowId,
      p_action: action,
      p_correction: Object.keys(correction).length ? correction : null,
      p_facility_id: facility.organization_id,
      p_request_id: requestId,
    });
    if (error) code = publicErrorCode(error.message);
  }
  revalidatePath(back.split("?")[0]);
  if (code) redirect(`${back}${back.includes("?") ? "&" : "?"}err=${code}`);
}

function statusLine(item: Item): string {
  if (item.protected) return "Protected by the patient";
  if (item.verification_status === "confirmed") {
    if (item.corrected_to) {
      return `Corrected to "${item.corrected_to}"${item.confirmed_by ? ` by ${item.confirmed_by}` : ""}${item.confirmed_at ? ` on ${fmtDate(item.confirmed_at)}` : ""}`;
    }
    return `Confirmed${item.confirmed_by ? ` by ${item.confirmed_by}` : ""}${item.confirmed_at ? ` on ${fmtDate(item.confirmed_at)}` : ""}`;
  }
  if (item.verification_status === "refuted") return "Marked not relevant";
  return "Reported by the patient · not confirmed";
}

// "family-medicine" -> "Family Medicine" (the summary carries codes, not display names).
const specialtyLabel = (code: string) => code.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

function answerLines(answers: Record<string, unknown> = {}): string[] {
  return Object.entries(answers)
    .filter(([k, v]) => k !== "protect" && v !== "has_items" && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => {
      const text = Array.isArray(v) ? v.map((x) => valueLabel(String(x))).join(", ") : typeof v === "boolean" ? (v ? "Yes" : "No") : valueLabel(String(v));
      // The intake speaks to the patient ("Your answer"); this panel is read by the clinician.
      const label = k === "status" || k === "answer" ? "Patient's answer" : fieldLabel(k);
      return `${label}${label.endsWith("?") ? "" : ":"} ${text}`;
    });
}

const btn = "inline-flex min-h-9 items-center rounded-[var(--radius-sm)] px-3 text-xs font-semibold";

function ItemActions({ item }: { item: Item }) {
  const hidden = (
    <>
      <input type="hidden" name="table" value={item.table} />
      <input type="hidden" name="row_id" value={item.row_id} />
      <input type="hidden" name="request_id" value={crypto.randomUUID()} />
    </>
  );
  return (
    <div className="mt-1.5 flex flex-wrap items-start gap-2">
      <form action={reconcileReportedFact}>
        {hidden}
        <input type="hidden" name="action" value="confirm" />
        <SubmitButton className={`${btn} bg-accent text-accent-fg`}>Confirm</SubmitButton>
      </form>
      <details className="group">
        <summary className={`${btn} cursor-pointer border border-line-strong text-ink-2`}>Correct</summary>
        <form action={reconcileReportedFact} className="mt-2 flex flex-wrap items-end gap-2">
          {hidden}
          <input type="hidden" name="action" value="confirm" />
          <label className="min-w-0 w-full text-xs text-ink-2 sm:w-auto">
            Corrected description
            <input name="display" required maxLength={200} defaultValue={item.summary}
              className="mt-1 block w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-1.5 text-sm text-ink sm:w-64" />
          </label>
          {item.table === "patient_immunizations" && (
            <label className="text-xs text-ink-2">
              Date given
              <input type="date" name="administered_on"
                className="mt-1 block rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-1.5 text-sm text-ink" />
            </label>
          )}
          <SubmitButton className={`${btn} bg-accent text-accent-fg`}>Confirm corrected</SubmitButton>
        </form>
      </details>
      <form action={reconcileReportedFact}>
        {hidden}
        <input type="hidden" name="action" value="refute" />
        <SubmitButton className={`${btn} border border-line-strong text-ink-2`}>Not relevant</SubmitButton>
      </form>
    </div>
  );
}

export async function PatientReportedHistoryPanel({ patientId }: { patientId: string }) {
  if (!UUID_RE.test(patientId ?? "")) return null;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) return null;
  const [history, perm, symptoms] = await Promise.all([
    supabase.rpc("api_list_patient_reported_history", { p_patient_id: patientId, p_facility_id: facility.organization_id }),
    supabase.rpc("api_has_permission", { p_facility_id: facility.organization_id, p_permission: "encounter.write" }),
    supabase.rpc("api_list_shared_symptom_summaries", { p_patient_id: patientId, p_facility_id: facility.organization_id }),
  ]);
  const data = history.data as { shared?: boolean; sections?: Section[] } | null;
  if (history.error || !data) return null;
  const sections = data.sections ?? [];
  const summaries = symptoms.error ? [] : ((symptoms.data as { items?: SymptomSummary[] } | null)?.items ?? []);
  if (data.shared && sections.length === 0 && summaries.length === 0) return null;
  const canReview = perm.data === true;
  const open = sections.reduce((n, s) => n + s.items.filter((i) => i.verification_status === "unconfirmed" && !i.protected).length, 0);

  return (
    <SectionCard
      title="Patient-reported history"
      titleId="patient-reported-history"
      description={
        data.shared
          ? `${open} item${open === 1 ? "" : "s"} waiting for review. Nothing here is a clinical finding until confirmed.`
          : undefined
      }
    >
      {summaries.length > 0 && (
        <section aria-labelledby="prh-symptom-check" className="mb-4">
          <h3 id="prh-symptom-check" className="text-xs font-semibold uppercase tracking-wide text-ink-3">Symptom check shared before the visit</h3>
          <ul className="mt-1.5 space-y-2">
            {summaries.map((s) => (
              <li key={s.session_id} className="rounded-[var(--radius-sm)] border border-line px-3 py-2 text-sm text-ink">
                <p className="break-words">
                  {s.category_label ?? "Symptoms"}
                  {s.urgency && <> · Navigator urgency: {URGENCY_LABEL[s.urgency] ?? s.urgency}</>}
                  {s.specialty_codes && s.specialty_codes.length > 0 && <> · Suggested: {s.specialty_codes.map(specialtyLabel).join(", ")}</>}
                </p>
                {symptomAnswerLines(s.answers).length > 0 && <p className="text-xs text-ink-2">{symptomAnswerLines(s.answers).join(" · ")}</p>}
                <p className="text-xs text-ink-3">
                  Reported by the patient{s.shared_at ? ` on ${fmtDate(s.shared_at)}` : ""}. Guidance only, not a diagnosis.
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!data.shared ? (
        <p className="text-sm text-ink-2">The patient chose to share their intake only with a team treating them during an open visit here.</p>
      ) : (
        <div className="space-y-4">
          {sections.map((s) => {
            const lines = answerLines(s.answers);
            return (
              <section key={s.key} aria-labelledby={`prh-${s.key}`}>
                <h3 id={`prh-${s.key}`} className="text-xs font-semibold uppercase tracking-wide text-ink-3">
                  {SECTION_META[s.key as IntakeSection]?.clinical ?? SECTION_META[s.key as IntakeSection]?.title ?? s.key}
                </h3>
                {lines.length > 0 && <p className="mt-1 text-xs text-ink-2">{lines.join(" · ")}</p>}
                <ul className="mt-1.5 space-y-2">
                  {s.items.map((item) => (
                    <li key={item.row_id} className="rounded-[var(--radius-sm)] border border-line px-3 py-2">
                      <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink">
                        <span className="break-words">{item.summary}</span>
                        {item.new_since_last_visit && item.verification_status === "unconfirmed" && (
                          <span className="rounded-[var(--radius-sm)] bg-accent-surface px-1.5 text-[11px] font-semibold text-accent-ink">New since last visit</span>
                        )}
                      </div>
                      <p className={`text-xs ${item.verification_status === "confirmed" ? "text-success" : "text-ink-3"}`}>{statusLine(item)}</p>
                      {canReview && item.verification_status === "unconfirmed" && !item.protected && <ItemActions item={item} />}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
