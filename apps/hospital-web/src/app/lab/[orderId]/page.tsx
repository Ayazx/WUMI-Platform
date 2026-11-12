import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { releaseReport, saveResults } from "./actions";

export const instant = false;

type OrderDetail = {
  id: string;
  patient_app_id: string;
  code_system: string;
  code_code: string;
  code_display: string;
  priority: string;
  status: string;
  reason: string | null;
  patient_age: number | null;
  patient_sex: string | null;
};

type Component = {
  component_system: string;
  component_code: string;
  default_unit: string | null;
  display_order: number;
};

type Range = {
  loinc_code: string;
  unit: string | null;
  sex: string | null;
  normal_low: number | null;
  normal_high: number | null;
};

type Draft = {
  code: string;
  code_display: string | null;
  value_quantity: number | null;
  unit: string | null;
  interpretation: string | null;
};

export default async function LabResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { orderId } = await params;
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const detail = await supabase.rpc("api_get_lab_order_detail", { p_order_id: orderId });
  if (detail.error) {
    return (
      <Shell>
        <p className="text-sm text-danger">{refusal(detail.error.message)}</p>
      </Shell>
    );
  }
  const order = (detail.data ?? null) as OrderDetail | null;
  if (!order) {
    return (
      <Shell>
        <p className="text-sm text-ink-3">No order with that id is visible to you.</p>
      </Shell>
    );
  }

  const report = await supabase.rpc("api_get_or_create_lab_diagnostic_report", {
    p_service_request_id: orderId,
  });
  if (report.error) {
    return (
      <Shell>
        <p className="text-sm text-danger">{refusal(report.error.message)}</p>
      </Shell>
    );
  }
  const reportId = String(report.data ?? "");

  const [components, draft] = await Promise.all([
    supabase
      .from("panel_components")
      .select("component_system, component_code, default_unit, display_order")
      .eq("panel_system", order.code_system)
      .eq("panel_code", order.code_code)
      .order("display_order"),
    supabase.rpc("api_get_lab_result_draft", { p_diagnostic_report_id: reportId }),
  ]);

  const rows = (components.data ?? []) as Component[];

  // Reference ranges come from the seeded catalog, which is explicitly a
  // LAB-CONFIRMABLE PREFILL and NOT authoritative (DF-48). Showing it is the point: a tech entering
  // a haemoglobin must see what normal looks like. Sending it with the value is what lets the
  // database flag the result, which it can only do when it has a range to compare against.
  const { data: rangeRows } = rows.length
    ? await supabase
        .from("analyte_reference_catalog")
        .select("loinc_code, unit, sex, normal_low, normal_high")
        .in("loinc_code", rows.map((r) => r.component_code))
    : { data: [] as Range[] };
  const catalog = (rangeRows ?? []) as Range[];
  const rangeFor = (code: string) =>
    catalog.find((r) => r.loinc_code === code && r.sex === order.patient_sex) ??
    catalog.find((r) => r.loinc_code === code && r.sex === "both") ??
    catalog.find((r) => r.loinc_code === code) ??
    null;

  const names = new Map<string, string>();
  if (rows.length > 0) {
    const { data: codes } = await supabase
      .from("codes")
      .select("code, display")
      .in("code", rows.map((r) => r.component_code));
    for (const c of (codes ?? []) as { code: string; display: string }[]) {
      names.set(c.code, c.display);
    }
  }
  const entered = new Map(
    ((draft.data ?? []) as Draft[]).map((d) => [d.code, d]),
  );
  const released = order.status === "completed";

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <Link href="/lab" className="text-xs text-accent-ink underline">← Lab inbox</Link>
      <h1 className="mt-2 text-2xl font-semibold">{order.code_display}</h1>
      <p className="mb-6 text-sm text-ink-3">
        <span className="font-mono">{order.patient_app_id}</span>
        {order.patient_age != null && <> · {order.patient_age}y</>}
        {order.patient_sex && <> · {order.patient_sex}</>}
        {" · "}
        <span className="uppercase tracking-wide text-warn">{order.priority}</span>
        {" · "}
        {released ? "released" : order.status}
      </p>

      {(sp.err || sp.ok) && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-2"
        >
          {sp.err ? refusal(sp.err) : `Saved ${sp.ok} result(s).`}
        </p>
      )}

      {order.reason && (
        <p className="mb-6 max-w-prose rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-2">
          <span className="text-xs uppercase tracking-wide text-ink-4">Reason </span>
          {order.reason}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-3">
          No analyte map for this panel, so there is nothing to enter yet.
        </p>
      ) : (
        <form action={saveResults} className="max-w-2xl">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="reportId" value={reportId} />
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="px-3 py-2 font-medium">Analyte</th>
                  <th className="px-3 py-2 font-medium">Value</th>
                  <th className="px-3 py-2 font-medium">Unit</th>
                  <th className="px-3 py-2 font-medium">Reference</th>
                  <th className="px-3 py-2 font-medium">Flag</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const prior = entered.get(c.component_code);
                  const unit = prior?.unit ?? c.default_unit ?? "";
                  const range = rangeFor(c.component_code);
                  return (
                    <tr key={c.component_code} className="border-t border-line">
                      <td className="px-3 py-2 text-ink-2">
                        {names.get(c.component_code) ?? c.component_code}
                        <span className="ml-2 font-mono text-xs text-ink-4">
                          {c.component_code}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          aria-label={`Value for ${c.component_code}`}
                          // The range rides in the field name so the action can send it with the
                          // value: one form, one round trip, no second lookup that could disagree.
                          // The display name rides in the key too: without it the observation is
                          // stored nameless, and the clinician reads a blank line with a number.
                          name={`v:|${c.component_system}|${c.component_code}|${encodeURIComponent(
                            names.get(c.component_code) ?? c.component_code,
                          )}|${unit}|${range?.normal_low ?? ""}|${range?.normal_high ?? ""}`}
                          defaultValue={prior?.value_quantity ?? ""}
                          inputMode="decimal"
                          className="w-28 rounded-lg border border-line bg-surface px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2 text-xs text-ink-3">{unit || "—"}</td>
                      <td className="px-3 py-2 text-xs tabular-nums text-ink-3">
                        {range
                          ? `${range.normal_low ?? "—"}–${range.normal_high ?? "—"} ${range.unit ?? ""}`.trim()
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-xs uppercase tracking-wide">
                        {prior?.interpretation ?? ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SubmitButton className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
            Save results
          </SubmitButton>
        </form>
      )}

      {!released && rows.length > 0 && (
        <form action={releaseReport} className="mt-8 max-w-2xl border-t border-line pt-6">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="reportId" value={reportId} />
          <p className="mb-3 text-sm text-ink-3">
            Releasing publishes the report to the patient and the ordering clinician.
            Abnormal values are flagged by the database, not by this screen.
          </p>
          <div className="flex items-center gap-2">
            <input
              name="stepupPassword"
              type="password"
              required
              placeholder="your password"
              aria-label="Password to sign the report"
              className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
            />
            <SubmitButton className="rounded-lg border border-line bg-raised px-4 py-2 text-sm font-semibold">
              Sign and release
            </SubmitButton>
          </div>
        </form>
      )}
    </main>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <Link href="/lab" className="text-xs text-accent-ink underline">← Lab inbox</Link>
      <div className="mt-4">{children}</div>
    </main>
  );
}
