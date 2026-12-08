import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { encounterClassLabel } from "@/lib/encounter-class";
import { ResultFlag } from "@/components/ui/result-flag";
import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  FlaskConical,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { selectedFacility } from "@/lib/facility-context";
import { PatientReportedHistoryPanel } from "@/components/patient-reported-history-panel";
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
  organization_id?: string;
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
  iso && Number.isFinite(Date.parse(iso))
    ? new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Karachi",
      }).format(new Date(iso))
    : "—";

export default async function VisitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string; from?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const [{ data, error }, facility] = await Promise.all([
    supabase.rpc("api_get_encounter_visit", { p_encounter_id: id }),
    selectedFacility(supabase),
  ]);

  if (error || !data) {
    const code = error?.message ?? "encounter_not_found";
    // The generic refusal copy is about the reception lookup; on a visit the honest reason is
    // narrower, so it is stated here instead — still with the code, never the code alone.
    const known =
      code === "not_authorized"
        ? "This visit is not open to you. It is shown to the clinician who recorded it, or to anyone the chart is currently open to, unless the patient has locked it in their private vault."
        : code === "encounter_not_found"
          ? "There is no visit under this link. It may be an old link, or the visit was never saved."
          : null;

    return (
      <div>
        <PageHeader
          backHref="/worklist"
          backLabel="Back to clinical work"
          kicker="Clinical Record · Single Visit"
          title="This visit cannot be shown"
        />
        <SectionCard className="max-w-2xl">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0 text-warn"
              aria-hidden="true"
            />
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-ink-2">
                {known ? `${known} (${code})` : refusal(code)}
              </p>
              <p className="text-xs leading-relaxed text-ink-3">
                This screen shows one visit. It is not the patient&apos;s whole
                chart, so nothing else is hidden behind this message.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  const visit = data as Visit;
  // A visit from another facility this clinician works at opens only where that chart is open (FB-D52).
  const fenced = Boolean(facility && visit.organization_id && visit.organization_id !== facility.organization_id)
    && (await supabase.rpc("api_patient_access_at", {
      p_patient_id: visit.patient_id, p_organization_id: facility!.organization_id,
    })).data !== true;
  if (fenced) {
    return (
      <div>
        <PageHeader backHref="/worklist" backLabel="Back to clinical work" kicker="Clinical Record · Single Visit"
          title="This visit cannot be shown" />
        <SectionCard className="max-w-2xl">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-ink-2">
              This visit was recorded at another facility you work at. Switch to that facility to open it.
            </p>
          </div>
        </SectionCard>
      </div>
    );
  }
  const observations = visit.observations ?? [];
  const addenda = visit.addenda ?? [];
  // An addendum moves a signed visit to "amended"; it is still signed and can take more addenda.
  const isSigned = visit.status === "finished" || visit.status === "signed" || visit.status === "amended";
  const cameFromChart = sp.from === "chart" && Boolean(visit.patient_id);
  const dentalHere = facility ? (await readDashboardCapabilities(supabase, facility.organization_id))?.dental === true : false;
  const rehabilitationPermission = visit.is_author && facility
    ? await supabase.rpc("api_has_permission", {
      p_facility_id: facility.organization_id, p_permission: "rehabilitation.plan.write",
    })
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        backHref={
          cameFromChart
            ? `/patients/${encodeURIComponent(visit.patient_id)}`
            : "/worklist"
        }
        backLabel={
          cameFromChart ? "Back to patient chart" : "Back to clinical work"
        }
        title={
          isSigned
            ? "Signed visit"
            : visit.status === "in-progress"
              ? "Visit in progress"
              : "Visit details"
        }
        subtitle={
          isSigned
            ? "The signed note and any later addenda are shown below."
            : "Visit note, observations, and recorded changes."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {visit.is_author && visit.status === "in-progress" && (
              <Link
                href={`/patients/${encodeURIComponent(visit.patient_id)}?visit=${encodeURIComponent(visit.id)}`}
                className="rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
              >
                Continue visit
              </Link>
            )}
            {dentalStageWorkspaceEnabled() && dentalHere && visit.is_author && (
              <Link href={`/visits/${encodeURIComponent(id)}/dental`} className={dentalStageButton}>Dental treatment</Link>
            )}
            {rehabilitationPermission?.data === true && (
              <Link href={`/visits/${encodeURIComponent(id)}/rehabilitation`}
                className="rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-sm font-semibold text-ink">
                Rehabilitation
              </Link>
            )}
            {(!isSigned || visit.status === "amended") && visit.status !== "in-progress" && (
              <StatusBadge status={visit.status} />
            )}
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-raised px-2.5 py-1 text-xs text-ink-3">
              {visit.is_author ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-accent-ink"
                  aria-hidden="true"
                />
              ) : (
                <Lock className="h-3.5 w-3.5 text-ink-4" aria-hidden="true" />
              )}
              <span>
                {visit.is_author
                  ? "You recorded this visit"
                  : "Recorded by a colleague"}
              </span>
            </span>
          </div>
        }
      />

      {(sp.ok || sp.err) && (
        <Banner tone={sp.err ? "warn" : "success"}>
          {sp.err ? refusal(sp.err) : sp.ok === "signed" ? "Visit signed and closed. Add any later correction as an addendum below." : "Addendum added."}
        </Banner>
      )}
      <PatientReportedHistoryPanel patientId={visit.patient_id} />

      <SectionCard
        title="Visit summary"
        titleId="visit-summary-heading"
        description={
          visit.class ? `Visit type: ${encounterClassLabel(visit.class)}` : undefined
        }
        action={
          <span className="font-mono text-xs tabular-nums text-ink-3">
            {stamp(visit.period_start)} → {stamp(visit.period_end)}
          </span>
        }
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-3.5">
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-4">
              Reason for visit
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {visit.reason ?? "—"}
            </dd>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-3.5">
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-4">
              Diagnosis
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {visit.diagnosis ?? "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-ink-4" aria-hidden="true" />
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-4">
              Clinical note
            </h3>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
            {visit.note || "No note text was saved with this visit."}
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title={`Observations · ${observations.length}`}
        titleId="visit-observations-heading"
        noPadding
      >
        {observations.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No observations recorded on this visit"
            description="Vitals, measurements, and point-of-care findings captured during this encounter appear here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {observations.map((o, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-hover/50"
              >
                <span className="font-medium text-ink">
                  {o.display ?? o.code ?? "—"}
                </span>
                {(o.value_quantity != null || o.value_string) && (
                  <span className="font-mono text-xs font-medium tabular-nums text-ink-2">
                    {o.value_quantity ?? o.value_string}
                    {o.value_unit ? ` ${o.value_unit}` : ""}
                  </span>
                )}
                {o.interpretation && <ResultFlag flag={o.interpretation} />}
                <span className="ml-auto font-mono text-xs tabular-nums text-ink-4">
                  {stamp(o.effective_time)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title={`Addenda · ${addenda.length}`}
        titleId="visit-addenda-heading"
        noPadding
      >
        {addenda.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" aria-hidden="true" />}
            title="No addenda on this visit"
            description="Signed visits are immutable. Clarifications added after signing appear here in chronological order."
          />
        ) : (
          <ol className="divide-y divide-line">
            {addenda.map((a, i) => (
              <li key={a.id} className="px-5 py-4 text-sm">
                <p className="font-mono text-xs tabular-nums text-ink-4">
                  Addendum {i + 1} · {stamp(a.created_at)}
                </p>
                <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-ink-2">
                  {a.note || "No text was saved with this addendum."}
                </p>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      {visit.is_author && isSigned ? (
        <SectionCard
          title="Add a signed-note addendum"
          titleId="add-addendum-heading"
          description="Your addendum will appear below the signed note with its own timestamp."
          className="max-w-2xl"
        >
          <form action={addAddendum}>
            <input type="hidden" name="encounterId" value={visit.id} />
            <label
              htmlFor="text"
              className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"
            >
              Add addendum
            </label>
            <textarea
              id="text"
              name="text"
              required
              rows={4}
              placeholder="What changed, and why"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />

            <div className="mt-4">
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold hover:bg-accent-hover">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add addendum</span>
              </SubmitButton>
            </div>
          </form>
        </SectionCard>
      ) : (
        <div className="flex max-w-2xl items-center gap-2.5 rounded-[var(--radius-md)] border border-line bg-raised px-4 py-3 text-sm text-ink-3">
          <Lock className="h-4 w-4 shrink-0 text-ink-4" aria-hidden="true" />
          <span>
            {visit.status === "in-progress"
              ? "Visit notes are edited in the open patient chart."
              : "Only the clinician who recorded the signed visit can add an addendum."}
          </span>
        </div>
      )}
    </div>
  );
}
