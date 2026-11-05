import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { finalizeEncounter, saveEncounter } from "./actions";

export const instant = false;

type Summary = {
  access?: Record<string, unknown>;
  summary?: {
    allergies?: Record<string, string>[];
    active_problems?: Record<string, string>[];
    current_medications?: Record<string, string>[];
    recent_results?: Record<string, string>[];
  };
  timeline?: unknown[];
};

export default async function PatientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const [{ data: record }, { data: summary }, { data: encounters }] =
    await Promise.all([
      supabase.rpc("api_get_patient_record", { p_patient_id: id }),
      supabase.rpc("api_get_clinician_summary", { p_patient_id: id }),
      supabase.rpc("api_list_patient_encounters", { p_patient_id: id }),
    ]);

  const patient = (record ?? {}) as Record<string, string>;
  const view = (summary ?? {}) as Summary;
  const access = view.access ?? {};
  const s = view.summary ?? {};
  const visits = (encounters ?? []) as {
    id: string;
    status: string;
    period_start: string | null;
    reason: string | null;
    note: string | null;
  }[];

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />

      <header className="mb-4">
        <h1 className="text-2xl font-semibold">
          {patient.given_name} {patient.family_name}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {patient.app_id} · {patient.gender} · born {patient.birth_date}
        </p>
      </header>

      <p className="mb-6 inline-block rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300">
        consent posture: <b>{String(access.posture ?? "—")}</b> · encounters{" "}
        {access.consent_encounters ? "granted" : "not granted"} · labs{" "}
        {access.consent_labs ? "granted" : "not granted"} · prescriptions{" "}
        {access.consent_prescriptions ? "granted" : "not granted"}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Active problems" rows={s.active_problems} nameKey="code_display" />
        <Panel title="Allergies" rows={s.allergies} nameKey="code_display" />
        <Panel title="Current medications" rows={s.current_medications} nameKey="code_display" />
        <Panel title="Recent results" rows={s.recent_results} nameKey="code_display" />
      </div>

      <section className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Encounter history · {visits.length}
        </h2>
        <ul className="divide-y divide-slate-800">
          {visits.slice(0, 8).map((v) => (
            <li key={v.id} className="py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-400">
                  {v.status}
                </span>
                <span className="text-slate-200">{v.reason ?? "—"}</span>
                <span className="ml-auto text-xs text-slate-500">
                  {v.period_start?.slice(0, 16).replace("T", " ")}
                </span>
              </div>
              {v.note && (
                <p className="mt-1 line-clamp-2 text-slate-400">{v.note}</p>
              )}
            </li>
          ))}
          {visits.length === 0 && (
            <li className="py-3 text-sm text-slate-500">No encounters yet.</li>
          )}
        </ul>
      </section>

      <section className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
          New encounter
        </h2>

        <form action={saveEncounter} className="grid gap-3">
          <input type="hidden" name="patientId" value={id} />
          <input
            name="reason"
            placeholder="Reason for visit"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <textarea
            name="note"
            rows={5}
            placeholder="Clinical note"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <textarea
            name="assessment"
            rows={3}
            placeholder="Assessment"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button className="w-fit rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
            Save encounter
          </button>
        </form>
      </section>
    </main>
  );
}

function Panel({
  title,
  rows,
  nameKey,
}: {
  title: string;
  rows?: Record<string, string>[];
  nameKey: string;
}) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
        {title} · {rows?.length ?? 0}
      </h2>
      <ul className="space-y-1 text-sm text-slate-300">
        {(rows ?? []).slice(0, 6).map((r, i) => (
          <li key={i}>
            {r[nameKey] ??
              r.code_display ??
              r.medication_code_display ??
              r.display ??
              "—"}
          </li>
        ))}
        {!rows?.length && <li className="text-slate-500">None.</li>}
      </ul>
    </section>
  );
}
