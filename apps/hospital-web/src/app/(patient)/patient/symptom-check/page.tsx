import Link from "next/link";
import { AlertTriangle, ShieldAlert, Stethoscope } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { evaluateSymptomCheck } from "./actions";

export const instant = false;

const RED_FLAG_OPTIONS = [
  { code: "chest_pain", label: "Chest pain or pressure" },
  { code: "severe_dyspnea", label: "Severe shortness of breath" },
  { code: "acute_neuro_deficit", label: "Sudden weakness, slurred speech, or facial droop" },
  { code: "uncontrolled_bleeding", label: "Uncontrolled bleeding or severe trauma" },
] as const;

const SYMPTOM_CATEGORIES = [
  { value: "general", label: "General / primary care concern" },
  { value: "cardiology", label: "Heart or blood pressure concern" },
  { value: "respiratory", label: "Breathing or cough" },
  { value: "musculoskeletal", label: "Joint, back, or mobility concern" },
  { value: "mental_health", label: "Stress, mood, or sleep concern" },
] as const;

const CONTROL =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";

export default async function PatientSymptomCheckPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    category?: string;
    specialty?: string;
    red_flag?: string;
    staffed?: string;
  }>;
}) {
  const [sp, supabase] = await Promise.all([searchParams, createServerSupabase()]);
  const { data: facilities } = await supabase
    .from("facilities")
    .select("id, name")
    .order("name")
    .limit(20);

  const emergencyInstructions =
    "If you have chest pain, severe shortness of breath, sudden weakness, uncontrolled bleeding, or altered consciousness, call emergency services or go to the nearest emergency department immediately.";

  const evaluated = Boolean(sp.status);
  const isUnapproved = sp.status === "protocol_not_approved";
  const hasRedFlag = sp.red_flag === "1";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Symptom check and care navigation"
        subtitle="Check urgent warning signs first. Staffed specialty routing is only shown when a facility has an approved clinical protocol and on-duty coverage."
      />

      <div
        role="region"
        aria-label="Emergency warning guidance"
        className="rounded-[var(--radius-lg)] border border-danger/45 bg-danger-surface p-4 text-sm text-danger"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Emergency guidance (always active)</p>
            <p className="mt-1 text-xs leading-relaxed">{emergencyInstructions}</p>
          </div>
        </div>
      </div>

      {evaluated && hasRedFlag && (
        <Banner tone="danger">
          Urgent red-flag symptoms were reported. Seek emergency medical care immediately rather
          than waiting for a routine clinic slot.
        </Banner>
      )}

      {evaluated && isUnapproved && (
        <Banner tone="warn">
          Automated specialty routing is not approved for the selected facility or no credentialed
          on-duty coverage is active right now. No diagnosis or automated triage was made—use
          emergency care if urgent, or book a primary-care review directly.
        </Banner>
      )}

      {evaluated && !isUnapproved && sp.specialty && (
        <SectionCard title="Approved navigation result">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-ink">
                Suggested clinic pathway:{" "}
                <span className="capitalize">{sp.specialty.replaceAll("_", " ")}</span>
              </p>
              <p className="text-xs text-ink-3">
                Based on the facility&apos;s approved routing protocol with active on-duty
                clinician coverage. This is navigation support, not a medical diagnosis.
              </p>
            </div>
            <Link
              href="/patient/appointments"
              className="rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
            >
              Browse appointments
            </Link>
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Check symptoms"
        description="Select any urgent warning signs and your main concern."
      >
        <form action={evaluateSymptomCheck} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-ink-2">
              Facility (optional)
              <select name="facilityId" defaultValue="" className={CONTROL}>
                <option value="">No facility selected (fail-closed check)</option>
                {(facilities ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-ink-2">
              Primary concern
              <select
                name="symptomCategory"
                defaultValue={sp.category ?? "general"}
                className={CONTROL}
              >
                {SYMPTOM_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="space-y-2 rounded-[var(--radius-md)] border border-line bg-sunken p-4">
            <legend className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-ink-2">
              <ShieldAlert className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
              Urgent warning signs
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {RED_FLAG_OPTIONS.map((opt) => (
                <label
                  key={opt.code}
                  className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-xs text-ink"
                >
                  <input
                    type="checkbox"
                    name="redFlags"
                    value={opt.code}
                    className="mt-0.5 h-4 w-4 accent-[var(--accent-text)]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-ink-3">
              <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
              Human clinical triage owns all unclear or urgent cases.
            </p>
            <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
              Check navigation
            </SubmitButton>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
