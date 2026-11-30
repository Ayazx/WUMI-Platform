import { Banner } from "@/components/ui/banner";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type Row = Record<string, unknown>;

export default async function WorklistPage() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const { data, error } = facility
    ? await supabase.rpc("api_get_clinician_worklist", {
        p_organization_id: facility.organization_id,
      })
    : { data: null, error: { message: "not_authorized" } };

  const payload = (data ?? {}) as Record<string, unknown>;
  const counts = (payload.counts ?? {}) as Record<string, number>;
  const lists = Object.entries(payload).filter(
    ([, v]) => Array.isArray(v),
  ) as [string, Row[]][];

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Clinician worklist</h1>
      <p className="mb-6 text-sm text-ink-3">Everything waiting on you right now.</p>

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {Object.entries(counts).map(([k, v]) => (
          <div
            key={k}
            className="rounded-xl border border-line bg-raised p-5"
          >
            <p className="text-3xl font-semibold tabular-nums">{v}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-ink-4">
              {k.replace(/_/g, " ")}
            </p>
          </div>
        ))}
      </section>

      {lists.map(([name, rows]) =>
        rows.length ? (
          <section key={name} className="mb-8">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
              {name.replace(/_/g, " ")} · {rows.length}
            </h2>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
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
                    <tr key={i} className="border-t border-line">
                      {Object.keys(rows[0]).map((k) => (
                        <td key={k} className="px-3 py-2 text-ink-2">
                          {k === "patient_id" && row[k] ? (
                            <a
                              href={`/patients/${row[k]}`}
                              className="text-accent-ink underline-offset-2 hover:underline"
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
    </div>
  );
}
