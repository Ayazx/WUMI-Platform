import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { addAddendum } from "./actions";

export const instant = false;

type Observation = {
  code_system: string | null;
  code: string | null;
  display: string | null;
  value_quantity: number | string | null;
  value_unit: string | null;
  value_string: string | null;
  interpretation: string | null;
  effective_time: string | null;
};

type Addendum = {
  id: string;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
};

type Visit = {
  id: string;
  patient_id: string;
  status: string;
  class: string | null;
  period_start: string | null;
  period_end: string | null;
  diagnosis: string | null;
  note: string | null;
  reason: string | null;
  recorded_by: string | null;
  is_author: boolean;
  observations: Observation[];
  addenda: Addendum[];
};

const stamp = (iso: string | null) =>
  iso ? iso.slice(0, 16).replace("T", " ") : "—";

export default async function VisitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const { data, error } = await supabase.rpc("api_get_encounter_visit", {
    p_encounter_id: id,
  });

  if (error || !data) {
    const code = error?.message ?? "encounter_not_found";
    // The generic refusal copy is about the reception lookup; on a visit the honest reason is
    // narrower, so it is stated here instead — still with the code, never the code alone.
    const known =
      code === "not_authorized"
        ? "This visit is not open to you. It is shown to the clinician who recorded it, or to anyone the chart is currently open to."
        : code === "encounter_not_found"
          ? "There is no visit under this link. It may be an old link, or the visit was never saved."
          : null;

    return (
      <main className="min-h-screen bg-surface p-8 text-ink">
        <Nav />
        <h1 className="text-2xl font-semibold">This visit cannot be shown</h1>
        <p className="mt-2 max-w-prose text-sm text-ink-2">
          {known ? `${known} (${code})` : refusal(code)}
        </p>
        <p className="mt-4 max-w-prose text-sm text-ink-3">
          This screen shows one visit. It is not the patient&apos;s whole chart, so nothing else is
          hidden behind this message.
        </p>
      </main>
    );
  }

  const visit = data as Visit;
  const observations = visit.observations ?? [];
  const addenda = visit.addenda ?? [];

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />

      <header className="mb-6 max-w-3xl">
        <h1 className="text-2xl font-semibold">One visit</h1>
        {/* One visit, and only one: a clinician reading this must not think they are seeing the
            chart, and there is deliberately no link to the record — it would refuse (G-84). */}
        <p className="mt-1 text-sm text-ink-3">
          This is a single visit — its note, observations and addenda. It is not the patient&apos;s
          whole chart: other visits, results and prescriptions are not shown here.
        </p>
      </header>

      {(sp.ok || sp.err) && (
        <Banner tone={sp.err ? "warn" : "success"}>
          {sp.err ? refusal(sp.err) : "Addendum added."}
        </Banner>
      )}

      <section className="mb-6 rounded-[var(--radius-md)] border border-line bg-raised p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded bg-surface px-2 py-0.5 text-xs uppercase tracking-wide text-ink-3">
            {visit.status}
          </span>
          {visit.class && (
            <span className="text-xs uppercase tracking-wide text-ink-4">{visit.class}</span>
          )}
          <span className="text-xs text-ink-3">
            {stamp(visit.period_start)} → {stamp(visit.period_end)}
          </span>
          <span className="ml-auto text-xs text-ink-4">
            {visit.is_author ? "You recorded this visit" : "Recorded by a colleague"}
          </span>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-4">Reason for visit</dt>
            <dd className="mt-0.5 text-sm text-ink-2">{visit.reason ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-4">Diagnosis</dt>
            <dd className="mt-0.5 text-sm text-ink-2">{visit.diagnosis ?? "—"}</dd>
          </div>
        </dl>

        <div className="mt-4">
          <h2 className="text-xs uppercase tracking-wide text-ink-4">Note</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink-2">
            {visit.note || "No note text was saved with this visit."}
          </p>
        </div>
      </section>

      <section className="mb-6 rounded-[var(--radius-md)] border border-line bg-raised p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
          Observations · {observations.length}
        </h2>
        <ul className="divide-y divide-line">
          {observations.map((o, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-3 py-2 text-sm">
              <span className="text-ink-2">{o.display ?? o.code ?? "—"}</span>
              {(o.value_quantity != null || o.value_string) && (
                <span className="text-xs tabular-nums text-ink-3">
                  {o.value_quantity ?? o.value_string}
                  {o.value_unit ? ` ${o.value_unit}` : ""}
                </span>
              )}
              {o.interpretation && (
                <span
                  className={`rounded px-1 text-[10px] font-semibold uppercase ${
                    ["L", "H", "LL", "HH", "A"].includes(String(o.interpretation))
                      ? "bg-danger-surface text-danger"
                      : "text-ink-4"
                  }`}
                >
                  {o.interpretation}
                </span>
              )}
              <span className="ml-auto text-xs text-ink-4">{stamp(o.effective_time)}</span>
            </li>
          ))}
          {observations.length === 0 && (
            <li className="py-2 text-sm text-ink-4">No observations recorded on this visit.</li>
          )}
        </ul>
      </section>

      <section className="mb-6 rounded-[var(--radius-md)] border border-line bg-raised p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
          Addenda · {addenda.length}
        </h2>
        <ol className="divide-y divide-line">
          {addenda.map((a, i) => (
            <li key={a.id} className="py-3 text-sm">
              <p className="text-xs text-ink-4">
                Addendum {i + 1} · {stamp(a.created_at)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-ink-2">
                {a.note || "No text was saved with this addendum."}
              </p>
            </li>
          ))}
          {addenda.length === 0 && (
            <li className="py-2 text-sm text-ink-4">No addenda on this visit.</li>
          )}
        </ol>
      </section>

      {visit.is_author ? (
        <form
          action={addAddendum}
          className="max-w-2xl rounded-[var(--radius-md)] border border-line bg-raised p-5"
        >
          <input type="hidden" name="encounterId" value={visit.id} />
          <label
            htmlFor="text"
            className="mb-1 block text-xs uppercase tracking-wide text-ink-4"
          >
            Add addendum
          </label>
          <textarea
            id="text"
            name="text"
            rows={4}
            placeholder="What changed, and why"
            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
          />
          <p className="mt-1 text-xs text-ink-4">
            An addendum is appended to this visit. The original note is never rewritten.
          </p>
          {visit.status === "in-progress" && (
            <p className="mt-1 text-xs text-warn">
              This visit is not signed yet. Addenda apply to a signed visit, so saving now will be
              refused — edit the note instead.
            </p>
          )}
          <SubmitButton className="mt-3 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover">
            Add addendum
          </SubmitButton>
        </form>
      ) : (
        <p className="max-w-2xl text-sm text-ink-4">
          Read-only: only the clinician who recorded this visit can add an addendum.
        </p>
      )}
    </main>
  );
}
