import { Fragment } from "react";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { InboxRefresh } from "@/components/inbox-refresh";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptPrescription, dispensePrescription } from "./actions";
import { DispenseForm } from "./dispense-form";
import { reasonOptions } from "@/lib/pharmacy-ack.mjs";

export const instant = false;

type Row = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  authored_on: string;
  patient_app_id: string;
  pharmacy_display_category: string | null;
};

type Finding = {
  finding_id: string;
  tier: string;
  kind: string;
  a: string;
  b: string | null;
  reason: string | null;
  action: string | null;
};

/**
 * Labels for coded reasons (D6-44). The allowed codes PER FINDING KIND live in
 * `lib/pharmacy-ack.mjs`, mirrored from the Flutter pharmacist screen and validated server-side.
 */
const REASONS: Record<string, string> = {
  prescriber_reviewed: "Prescriber reviewed this combination",
  acted_on_guidance: "Acted on the guidance above",
  benefit_outweighs_risk: "Benefit outweighs the risk for this patient",
  patient_counselled: "Patient counselled on the risk",
  product_identity_confirmed_pack: "Product identity confirmed from the pack",
  product_confirmed_prescriber: "Product confirmed with the prescriber",
};

/** `contraindicated` is a non-overridable hard-stop; only `major` findings are overridable. */
const gatingMajor = (findings: Finding[]) =>
  findings.filter((f) => f.tier === "major");
const hardStopContraindicated = (findings: Finding[]) =>
  findings.filter((f) => f.tier === "contraindicated");

type SafetyState = {
  major: Finding[];
  contraindicated: Finding[];
  digest: string | null;
};


export default async function PharmacyPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const [{ data, error }, { data: mine }, { data: pollSeconds }] = await Promise.all([
    supabase.rpc("api_get_pharmacy_inbox", {}),
    // The inbox withholds the drug name until a script is claimed (D6-28/D6-39), and a pharmacist
    // must not dispense blind — so claimed rows get their name from the my-work list, which is
    // exactly the surface that may show it.
    supabase.rpc("api_get_pharmacy_prescriptions", {}),
    supabase.rpc("inbox_poll_interval_seconds"),
  ]);

  const names = new Map(
    ((mine ?? []) as { id: string; medication_code_display: string | null }[]).map((m) => [
      m.id,
      m.medication_code_display,
    ]),
  );
  const rows = (data ?? []) as Row[];
  const waiting = rows.filter((r) => !r.accepted).length;

  // The safety check is RECOMPUTED by the dispense RPC under its lock; this read exists only so the
  // pharmacist sees the pair and can record a reason before pressing the button. A failed check is
  // carried as the error message, never as "no findings" — fail-closed, like the RPC.
  const safety = new Map<string, SafetyState | string>();
  await Promise.all(
    rows
      .filter((r) => r.accepted && r.status === "active")
      .map(async (r) => {
        const { data: checked, error: checkError } = await supabase.rpc(
          "api_check_medication_safety",
          { p_medication_request_id: r.id },
        );
        if (checkError) {
          safety.set(r.id, checkError.message);
          return;
        }
        const payload = (checked ?? {}) as {
          findings?: Finding[];
          result_digest?: string | null;
        };
        const found = payload.findings ?? [];
        safety.set(r.id, {
          major: gatingMajor(found),
          contraindicated: hardStopContraindicated(found),
          digest: payload.result_digest ?? null,
        });
      }),
  );

  return (
    <div>
      <InboxRefresh intervalSeconds={Number(pollSeconds ?? 30)} />
      <h1 className="mb-1 text-2xl font-semibold">Pharmacy inbox</h1>
      <p className="mb-6 text-sm text-ink-3">
        {waiting} waiting to be claimed · {rows.length} in the inbox
      </p>

      {(sp.ok || sp.err || error) && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-2"
        >
          {sp.err ? refusal(sp.err) : error ? refusal(error.message) : (sp.ok === "accepted" ? "Prescription claimed." : "Dispensed.")}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Patient", "Category", "Priority", "Status", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const check = safety.get(r.id);
              const safetyState = typeof check === "object" && check !== null ? check : null;
              const findings = safetyState?.major ?? [];
              const contraindicated = safetyState?.contraindicated ?? [];
              const checkFailed = typeof check === "string" ? check : null;
              const formId = `dispense-${r.id}`;
              return (
              <Fragment key={r.id}>
              <tr className="border-t border-line">
                <td className="px-3 py-2 font-mono text-xs text-ink-2">{r.patient_app_id}</td>
                <td className="px-3 py-2 text-ink-2">
                  {r.accepted ? (names.get(r.id) ?? r.pharmacy_display_category ?? "—") : "—"}
                  <span className="ml-2 text-xs text-ink-4">
                    {r.pharmacy_display_category ?? ""}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-warn">
                  {r.priority}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-ink-3">
                  {r.accepted ? "claimed" : r.status}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    {!r.accepted && (
                      <form action={acceptPrescription}>
                        <input type="hidden" name="requestId" value={r.id} />
                        <SubmitButton className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold">
                          Accept
                        </SubmitButton>
                      </form>
                    )}
                    {r.accepted && r.status === "active" && contraindicated.length === 0 && !checkFailed && (
                      <DispenseForm
                        formId={formId}
                        requestId={r.id}
                        expectedResultDigest={safetyState?.digest ?? null}
                        action={dispensePrescription}
                      />
                    )}
                    {r.accepted && r.status === "active" && contraindicated.length > 0 && (
                      <span className="rounded-lg border border-danger/40 bg-danger-surface/30 px-2.5 py-1 text-xs font-semibold text-danger">
                        Blocked — contact prescriber
                      </span>
                    )}
                  </div>
                </td>
              </tr>
              {checkFailed && (
                <tr className="border-t border-line bg-danger-surface/20">
                  <td colSpan={5} className="px-3 py-2 text-xs text-danger">
                    The safety check could not run ({refusal(checkFailed)}). Dispensing stays
                    blocked until it does — the server refuses too.
                  </td>
                </tr>
              )}
              {contraindicated.length > 0 && (
                <tr className="border-t border-line bg-danger-surface/25">
                  <td colSpan={5} className="px-3 py-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-danger">
                      Clinical hazard — contraindicated ({contraindicated.length}). Dispensing is
                      blocked; contact the prescriber to change or cancel this prescription.
                    </p>
                    <ul className="grid gap-2">
                      {contraindicated.map((f) => (
                        <li key={f.finding_id} className="rounded-lg border border-danger/40 bg-surface p-3">
                          <p className="text-sm font-semibold text-danger">
                            {f.b ? `${f.a} + ${f.b}` : f.a}
                            <span className="ml-2 text-xs uppercase tracking-wide">
                              {f.tier} · {f.kind}
                            </span>
                          </p>
                          {f.reason && <p className="mt-1 text-xs text-ink-2">{f.reason}</p>}
                          {f.action && <p className="mt-1 text-xs text-ink-3">{f.action}</p>}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
              {findings.length > 0 && contraindicated.length === 0 && (
                <tr className="border-t border-line bg-warn-surface/20">
                  <td colSpan={5} className="px-3 py-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-warn">
                      Safety check — {findings.length} interaction
                      {findings.length === 1 ? "" : "s"} must be acknowledged before dispensing
                    </p>
                    <ul className="grid gap-3">
                      {findings.map((f) => (
                        <li key={f.finding_id} className="rounded-lg border border-warn/30 bg-surface p-3">
                          <p className="text-sm font-semibold text-ink">
                            {f.b ? `${f.a} + ${f.b}` : f.a}
                            <span className="ml-2 text-xs uppercase tracking-wide text-warn">
                              {f.tier} · {f.kind}
                            </span>
                          </p>
                          {f.reason && <p className="mt-1 text-xs text-ink-2">{f.reason}</p>}
                          {f.action && <p className="mt-1 text-xs text-ink-3">{f.action}</p>}
                          <select
                            form={formId}
                            name={`ack:${f.finding_id}`}
                            required
                            defaultValue=""
                            aria-label={`Reason for ${f.b ? `${f.a} and ${f.b}` : f.a}`}
                            className="mt-2 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
                          >
                            <option value="" disabled>
                              Record why this is being dispensed…
                            </option>
                            {reasonOptions(f.kind).map((code) => (
                              <option key={code} value={code}>{REASONS[code]}</option>
                            ))}
                          </select>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
              </Fragment>
              );
            })}
            {rows.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={5} className="px-3 py-6 text-sm text-ink-4">
                  No prescriptions routed to this pharmacy.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
