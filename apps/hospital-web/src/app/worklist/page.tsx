import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";

export const instant = false;

type Row = Record<string, unknown>;

export default async function WorklistPage() {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_get_clinician_worklist", {
    p_organization_id: null,
  });

  const payload = (data ?? {}) as Record<string, unknown>;
  const counts = (payload.counts ?? {}) as Record<string, number>;
  const lists = Object.entries(payload).filter(
    ([, v]) => Array.isArray(v),
  ) as [string, Row[]][];

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />
      <h1 className="mb-1 text-2xl font-semibold">Clinician worklist</h1>
      <p className="mb-6 text-sm text-slate-400">
        {error ? error.message : "Everything waiting on you right now."}
      </p>

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {Object.entries(counts).map(([k, v]) => (
          <div
            key={k}
            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
          >
            <p className="text-3xl font-semibold tabular-nums">{v}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">
              {k.replace(/_/g, " ")}
            </p>
          </div>
        ))}
      </section>

      {lists.map(([name, rows]) =>
        rows.length ? (
          <section key={name} className="mb-8">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
              {name.replace(/_/g, " ")} · {rows.length}
            </h2>
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {Object.keys(rows[0]).map((k) => (
                      <th key={k} className="px-3 py-2 font-medium">
                        {k.replace(/_/g, " ")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i} className="border-t border-slate-800">
                      {Object.keys(rows[0]).map((k) => (
                        <td key={k} className="px-3 py-2 text-slate-300">
                          {k === "patient_id" && row[k] ? (
                            <a
                              href={`/patients/${row[k]}`}
                              className="text-teal-400 underline-offset-2 hover:underline"
                            >
                              open
                            </a>
                          ) : (
                            String(row[k] ?? "—")
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null,
      )}
    </main>
  );
}
