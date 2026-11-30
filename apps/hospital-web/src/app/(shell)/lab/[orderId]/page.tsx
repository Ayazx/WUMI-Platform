import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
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
  diagnostic_report_id: string | null;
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
  value_codeable_system?: string | null;
  value_codeable_code?: string | null;
  value_codeable_display?: string | null;
  unit: string | null;
  interpretation: string | null;
};

type ValueSetOption = {
  loinc_code: string;
  answer_system: string;
  answer_code: string;
  answer_display: string;
  display_order: number;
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
      <div>
        <Link href="/lab" className="text-xs text-accent-ink underline">← Lab inbox</Link>
        <p className="text-sm text-danger">{refusal(detail.error.message)}</p>
      </div>
    );
  }
  const order = (detail.data ?? null) as OrderDetail | null;
  if (!order) {
    return (
      <div>
        <Link href="/lab" className="text-xs text-accent-ink underline">← Lab inbox</Link>
        <p className="text-sm text-ink-3">No order with that id is visible to you.</p>
      </div>
    );
  }

  const reportId = String(order.diagnostic_report_id ?? "");

  const [components, draft] = await Promise.all([
    supabase
      .from("panel_components")
      .select("component_system, component_code, default_unit, display_order")
      .eq("panel_system", order.code_system)
      .eq("panel_code", order.code_code)
      .order("display_order"),
    reportId
      ? supabase.rpc("api_get_lab_result_draft", { p_diagnostic_report_id: reportId })
      : Promise.resolve({ data: [] as Draft[] }),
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
  const valueSets = new Map<string, ValueSetOption[]>();
  if (rows.length > 0) {
    const componentCodes = rows.map((r) => r.component_code);
    const [{ data: codes }, { data: vsRows }] = await Promise.all([
      supabase
        .from("codes")
        .select("code, display")
        .eq("system", "http://loinc.org")
        .in("code", componentCodes),
      supabase
        .from("analyte_value_sets")
        .select("loinc_code, answer_system, answer_code, answer_display, display_order")
        .eq("loinc_system", "http://loinc.org")
        .in("loinc_code", componentCodes)
        .order("display_order"),
    ]);
    for (const c of (codes ?? []) as { code: string; display: string }[]) {
      names.set(c.code, c.display);
    }
    for (const vs of (vsRows ?? []) as ValueSetOption[]) {
      const list = valueSets.get(vs.loinc_code) ?? [];
      list.push(vs);
      valueSets.set(vs.loinc_code, list);
    }
  }
  const entered = new Map(
    ((draft.data ?? []) as Draft[]).map((d) => [d.code, d]),
  );
  const released = order.status === "completed";

  return (
    <div>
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

      {/* The database owns release state; this label only restates it. Unsigned results are never
          presented as final, even after they have been saved and are readable. */}
      {!released && entered.size > 0 && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn-surface/30 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-warn">
          Provisional — saved, not yet released to the patient or ordering clinician
        </p>
      )}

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
                  const options = valueSets.get(c.component_code) ?? [];
                  const priorCoded =
                    prior?.value_codeable_system && prior?.value_codeable_code
                      ? `${prior.value_codeable_system}|${prior.value_codeable_code}|${prior.value_codeable_display ?? ""}`
                      : "";
                  return (
                    <tr key={c.component_code} className="border-t border-line">
                      <td className="px-3 py-2 text-ink-2">
                        {names.get(c.component_code) ?? c.component_code}
                        <span className="ml-2 font-mono text-xs text-ink-4">
                          {c.component_code}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {options.length > 0 ? (
                          <select
                            aria-label={`Value for ${c.component_code}`}
                            name={`c:|${c.component_system}|${c.component_code}|${encodeURIComponent(
                              names.get(c.component_code) ?? c.component_code,
                            )}`}
                            defaultValue={priorCoded}
                            className="w-40 rounded-lg border border-line bg-surface px-2 py-1 text-sm"
                          >
                            <option value="">Select…</option>
                            {options.map((opt) => (
                              <option
                                key={`${opt.answer_system}|${opt.answer_code}`}
                                value={`${opt.answer_system}|${opt.answer_code}|${opt.answer_display}`}
                              >
                                {opt.answer_display}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            aria-label={`Value for ${c.component_code}`}
                            // The field name is an untrusted transport key: code, display and unit.
                            // The server re-reads the reference range and display from the database,
                            // so editing this hidden key cannot change a result's abnormal flag.
                            name={`v:|${c.component_system}|${c.component_code}|${encodeURIComponent(
                              names.get(c.component_code) ?? c.component_code,
                            )}|${unit}|${range?.normal_low ?? ""}|${range?.normal_high ?? ""}`}
                            defaultValue={prior?.value_quantity ?? ""}
                            inputMode="decimal"
                            className="w-28 rounded-lg border border-line bg-surface px-2 py-1 text-sm"
                          />
                        )}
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

      {!released && rows.length > 0 && reportId && (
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
    </div>
  );
}
