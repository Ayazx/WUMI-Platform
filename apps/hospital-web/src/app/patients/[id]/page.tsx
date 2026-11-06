import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { createOrder, finalizeEncounter, prescribe, saveEncounter } from "./actions";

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
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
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
  const draft = visits.find((v) => v.status === "in-progress");

  const [{ data: thread }, { data: formulary }] = draft
    ? await Promise.all([
        supabase.rpc("api_get_care_thread", { p_encounter_id: draft.id }),
        supabase
          .from("codes")
          .select("code, display")
          .eq("system", "urn:wumi:formulary")
          .order("display")
          .limit(60),
      ])
    : [{ data: null }, { data: null }];

  const items = ((thread as { items?: Record<string, string>[] } | null)?.items ?? []);
  const meds = (formulary ?? []) as { code: string; display: string }[];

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

      {(sp.ok || sp.err) && (
        <p
          className={
            sp.err
              ? "mb-6 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300"
              : "mb-6 rounded-lg border border-teal-900 bg-teal-950/40 px-3 py-2 text-sm text-teal-300"
          }
        >
          {sp.err ?? `Saved (${sp.ok}).`}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Active problems" rows={s.active_problems} nameKey="code_display" />
        <Panel title="Allergies" rows={s.allergies} nameKey="code_display" />
        <Panel title="Current medications" rows={s.current_medications} nameKey="code_display" />
        <Panel title="Recent results" rows={s.recent_results} nameKey="code_display" />
      </div>

      {draft && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <form action={createOrder} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Order a test
            </h2>
            <input type="hidden" name="patientId" value={id} />
            <input type="hidden" name="encounterId" value={draft.id} />
            <input type="hidden" name="system" value="http://loinc.org" />
            <div className="grid gap-3">
              <select name="code" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                {[["58410-2", "CBC panel"], ["4548-4", "HbA1c"], ["2345-7", "Glucose"], ["2160-0", "Creatinine"]].map(([c, d]) => (
                  <option key={c} value={c}>{d} ({c})</option>
                ))}
              </select>
              <input name="display" required placeholder="Test name" defaultValue="CBC panel" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
              <input name="reason" placeholder="Clinical reason" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
              <button className="w-fit rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
                Send to lab
              </button>
            </div>
          </form>
          <form action={prescribe} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Prescribe
            </h2>
            <input type="hidden" name="patientId" value={id} />
            <input type="hidden" name="encounterId" value={draft.id} />
            <div className="grid gap-3">
              <select name="medication" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                {meds.map((m) => (
                  <option key={m.code} value={`${m.code}|${m.display}`}>{m.display}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <select name="frequency" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm">
                  {["OD", "BD", "TDS", "QID"].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <input name="durationDays" type="number" min="1" defaultValue="7" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" />
                <input name="dispenseQuantity" type="number" min="1" defaultValue="14" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" />
              </div>
              <input name="instructions" placeholder="Instructions (after meals…)" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-xs text-amber-400">
                <input type="checkbox" name="allergyOverride" className="accent-amber-500" />
                override allergy block
              </label>
              <input name="allergyOverrideReason" placeholder="Override reason" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
              <button className="w-fit rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
                Prescribe
              </button>
            </div>
          </form>
        </div>
      )}

      {draft && items.length > 0 && (
        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
            This encounter · {items.length}
          </h2>
          <ul className="divide-y divide-slate-800">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 py-2 text-sm">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-400">
                  {it.entry_type?.replace("_", " ")}
                </span>
                <span className="text-slate-200">{it.title}</span>
                <span className="ml-auto text-xs text-slate-500">{it.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
