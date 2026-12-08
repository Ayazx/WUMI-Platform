import { formatTimestamp } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { PasswordInput } from "@/components/ui/password-input";
import { QueueViewLinks } from "@/components/queue-view-links";
import {
  ageGroups, controlClass, fieldClass, labConfirmations, labRefusal, outlineButtonClass, policyStates,
  primaryButtonClass, sexScopes,
} from "@/components/lab/copy";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { changeLabPolicy } from "./actions";

export const instant = false;

type Policy = {
  id: string; loinc_code: string; analyte: string; analyzer_name: string; method_name: string; specimen_type: string;
  unit: string; age_group: string; sex_scope: string; ref_low: number | null; ref_high: number | null;
  decision_limit_note: string | null; critical_low: number | null; critical_high: number | null;
  state: "active" | "scheduled" | "pending_approval" | "retired"; proposed_by_me: boolean;
  proposed_at: string; approved_at: string | null; effective_from: string; retired_at: string | null;
};
type Catalog = {
  ok: true; status: "unconfigured" | "configured"; can_propose: boolean; can_approve: boolean;
  policies: Policy[]; analytes: { code: string; display: string }[];
};

const stateTone: Record<string, string> = {
  active: "border-success/35 bg-success-surface text-success",
  scheduled: "border-line-strong bg-raised text-ink-2",
  pending_approval: "border-warn/35 bg-warn-surface text-warn",
  retired: "border-line-strong bg-raised text-ink-3",
};

function range(low: number | null, high: number | null, unit: string) {
  if (low === null && high === null) return "Not set";
  if (low === null) return `≤ ${high} ${unit}`;
  if (high === null) return `≥ ${low} ${unit}`;
  return `${low} – ${high} ${unit}`;
}

function criticalText(low: number | null, high: number | null, unit: string) {
  if (low === null && high === null) return "Not set";
  return [low !== null && `< ${low}`, high !== null && `> ${high}`].filter(Boolean).join(" or ") + ` ${unit}`;
}

export default async function LabCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const { saved, err } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_list_lab_analyzer_policies", { p_facility_id: facility.id }) : null;
  const catalog = result?.data as Catalog | undefined;
  const ready = Boolean(facility && catalog?.ok && !result?.error);

  return (
    <div className="space-y-5">
      <PageHeader kicker="Laboratory" title="Analyzer and interval policy" subtitle={facility?.name}
        backHref="/lab" backLabel="Back to lab orders" />
      <QueueViewLinks label="Lab governance" views={[
        { href: "/lab", label: "Lab orders", selected: false },
        { href: "/lab/catalog", label: "Analyzer policy", selected: true },
        { href: "/lab/amendments", label: "Specimens and amendments", selected: false },
      ]} />
      {saved && Object.hasOwn(labConfirmations, saved) && <Banner>{labConfirmations[saved]}</Banner>}
      {err && <Banner tone="danger">{labRefusal(err)}</Banner>}
      {!ready || !catalog || !facility ? (
        <Banner tone="warn">Choose a laboratory where you hold a lab role to view analyzer policy.</Banner>
      ) : (
        <>
          {catalog.status === "unconfigured" && (
            <Banner tone="warn">
              Unconfigured — requires lab director approval. No reference intervals or critical limits are in force at this lab, so results are not flagged against a local policy. Wumi never supplies reference ranges of its own.
            </Banner>
          )}

          <SectionCard title="Policies" titleId="policies"
            description="Reference interval, clinical decision limit and critical call-back limits are kept separate. Each policy is scoped to one analyzer, method, specimen, unit, age group and sex.">
            {catalog.policies.length === 0 ? <p className="text-sm text-ink-3">No analyzer policies have been proposed at this lab.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] text-left text-sm">
                  <caption className="sr-only">Analyzer policies at this laboratory</caption>
                  <thead className="border-b border-line text-xs uppercase tracking-[0.06em] text-ink-3">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-semibold">Analyte and scope</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Reference interval</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Decision limit</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Critical limits</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">State</th>
                      <th scope="col" className="py-2 font-semibold"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line align-top">
                    {catalog.policies.map((policy) => (
                      <tr key={policy.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-ink">{policy.analyte} <span className="font-mono text-xs text-ink-3">{policy.loinc_code}</span></p>
                          <p className="text-ink-3">{policy.analyzer_name} · {policy.method_name} · {policy.specimen_type} · {ageGroups[policy.age_group] ?? policy.age_group} · {sexScopes[policy.sex_scope] ?? policy.sex_scope}</p>
                        </td>
                        <td className="py-3 pr-3 tabular-nums">{range(policy.ref_low, policy.ref_high, policy.unit)}</td>
                        <td className="py-3 pr-3">{policy.decision_limit_note ?? "Not set"}</td>
                        <td className="py-3 pr-3 tabular-nums">{criticalText(policy.critical_low, policy.critical_high, policy.unit)}</td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${stateTone[policy.state]}`}>
                            {policyStates[policy.state] ?? policy.state}
                          </span>
                          <p className="mt-1 text-xs tabular-nums text-ink-3">From {formatTimestamp(policy.effective_from)}</p>
                        </td>
                        <td className="space-y-2 py-3">
                          {catalog.can_approve && policy.state === "pending_approval" && !policy.proposed_by_me && (
                            <form action={changeLabPolicy.bind(null, facility.id, "approve")} className="grid gap-2">
                              <input type="hidden" name="policy" value={policy.id} />
                              <label className={fieldClass}>Your password to sign
                                <PasswordInput name="password" required autoComplete="current-password" className={controlClass} />
                              </label>
                              <SubmitButton className={primaryButtonClass}>Approve policy</SubmitButton>
                            </form>
                          )}
                          {catalog.can_approve && policy.state === "pending_approval" && policy.proposed_by_me && (
                            <p className="text-xs text-ink-3">Awaiting a second lab director.</p>
                          )}
                          {catalog.can_approve && policy.state !== "retired" && (
                            <details className="max-w-48">
                              <summary className={`${outlineButtonClass} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Retire</summary>
                              <p className="my-2 text-xs text-ink-2">New results stop using these limits. Restoring them needs a new proposal and a second director.</p>
                              <form action={changeLabPolicy.bind(null, facility.id, "retire")}>
                                <input type="hidden" name="policy" value={policy.id} />
                                <SubmitButton className={outlineButtonClass}>Confirm retire</SubmitButton>
                              </form>
                            </details>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {catalog.can_propose && (
            <SectionCard title="Propose a policy" titleId="propose"
              description="Enter the limits from your analyzer validation and the laboratory's approved procedure. A different lab director signs before the policy takes effect.">
              {catalog.analytes.length === 0 ? <p className="text-sm text-ink-3">No coded analytes are installed in the test catalog.</p> : (
                <form action={changeLabPolicy.bind(null, facility.id, "propose")} className="space-y-4">
                  <input type="hidden" name="request" value={randomUUID()} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className={`${fieldClass} sm:col-span-3`}>Analyte
                      <select name="analyte" required defaultValue="" className={controlClass}>
                        <option value="" disabled>Choose a coded analyte</option>
                        {catalog.analytes.map((a) => <option key={a.code} value={a.code}>{a.display} ({a.code})</option>)}
                      </select>
                    </label>
                    <label className={fieldClass}>Analyzer
                      <input name="analyzer" required minLength={2} maxLength={120} className={controlClass} autoComplete="off" />
                    </label>
                    <label className={fieldClass}>Method
                      <input name="method" required minLength={2} maxLength={120} className={controlClass} autoComplete="off" />
                    </label>
                    <label className={fieldClass}>Specimen type
                      <input name="specimen" required minLength={2} maxLength={80} className={controlClass} autoComplete="off" />
                    </label>
                    <label className={fieldClass}>Unit
                      <input name="unit" required maxLength={40} className={controlClass} autoComplete="off" />
                    </label>
                    <label className={fieldClass}>Age group
                      <select name="age" defaultValue="all" className={controlClass}>
                        {Object.entries(ageGroups).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                      </select>
                    </label>
                    <label className={fieldClass}>Sex
                      <select name="sex" defaultValue="all" className={controlClass}>
                        {Object.entries(sexScopes).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                  <fieldset className="grid gap-3 sm:grid-cols-2">
                    <legend className="mb-2 text-sm font-semibold text-ink">Reference interval</legend>
                    <label className={fieldClass}>Lower limit
                      <input name="ref_low" type="number" step="any" className={`${controlClass} tabular-nums`} />
                    </label>
                    <label className={fieldClass}>Upper limit
                      <input name="ref_high" type="number" step="any" className={`${controlClass} tabular-nums`} />
                    </label>
                  </fieldset>
                  <label className={fieldClass}>Clinical decision limit (optional)
                    <textarea name="decision" minLength={3} maxLength={600} rows={2} className={controlClass} />
                  </label>
                  <fieldset className="grid gap-3 sm:grid-cols-2">
                    <legend className="mb-2 text-sm font-semibold text-ink">Critical call-back limits</legend>
                    <label className={fieldClass}>Critical low
                      <input name="critical_low" type="number" step="any" className={`${controlClass} tabular-nums`} />
                    </label>
                    <label className={fieldClass}>Critical high
                      <input name="critical_high" type="number" step="any" className={`${controlClass} tabular-nums`} />
                    </label>
                  </fieldset>
                  <label className={`${fieldClass} sm:max-w-xs`}>Effective from (clinic time, optional)
                    <input name="effective" type="datetime-local" className={controlClass} />
                  </label>
                  <SubmitButton className={primaryButtonClass}>Propose policy</SubmitButton>
                </form>
              )}
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
