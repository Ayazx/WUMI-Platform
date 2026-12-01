import { AlertCircle, Building2, Clock, Stethoscope } from "lucide-react";
import { formatTimestamp } from "@/components/patient/patient-data";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";

export type PatientReferralRow = {
  id: string;
  patient_id?: string;
  encounter_id?: string | null;
  from_facility_id?: string;
  from_facility_name?: string | null;
  to_facility_id?: string | null;
  to_facility_name?: string | null;
  referring_clinician_name?: string | null;
  target_specialty: string;
  priority: string;
  status: string;
  reason_text: string;
  clinical_notes?: string | null;
  response_note?: string | null;
  created_at: string;
  responded_at?: string | null;
};

function PriorityPill({ priority }: { priority: string }) {
  const norm = priority.toLowerCase();
  const isStat = norm === "stat";
  const isUrgent = norm === "urgent";
  const style = isStat
    ? "border-danger/40 bg-danger-surface text-danger"
    : isUrgent
      ? "border-warn/40 bg-warn-surface text-warn"
      : "border-line-strong bg-surface text-ink-3";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${style}`}
    >
      {isStat || isUrgent ? (
        <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {norm}
    </span>
  );
}

export function parsePatientReferrals(raw: unknown): PatientReferralRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is PatientReferralRow =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as PatientReferralRow).id === "string" &&
      typeof (item as PatientReferralRow).target_specialty === "string",
  );
}

export function PatientReferralsCard({
  referrals,
  titleId = "patient-referrals-heading",
}: {
  referrals: PatientReferralRow[];
  titleId?: string;
}) {
  const activeCount = referrals.filter(
    (r) => r.status === "pending" || r.status === "accepted",
  ).length;

  return (
    <SectionCard
      title="Specialist Referrals"
      titleId={titleId}
      description={
        referrals.length > 0
          ? `${activeCount} active · ${referrals.length} total specialist ${
              referrals.length === 1 ? "referral" : "referrals"
            } from your care team.`
          : "Track active and completed specialist referrals issued by your care team."
      }
      noPadding={referrals.length === 0}
    >
      {referrals.length === 0 ? (
        <EmptyState
          icon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          title="No specialist referrals yet"
          description="When a clinician refers you to a specialist department or partner facility, its status and clinical summary will appear here."
        />
      ) : (
        <ul className="divide-y divide-line">
          {referrals.map((ref) => (
            <li
              key={ref.id}
              className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Stethoscope
                    className="h-4 w-4 shrink-0 text-accent-ink"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-ink">
                    {ref.target_specialty}
                  </p>
                  <PriorityPill priority={ref.priority} />
                  <StatusBadge status={ref.status} />
                </div>

                <p className="text-xs leading-relaxed text-ink-2">
                  {ref.reason_text}
                </p>

                {ref.clinical_notes && (
                  <p className="text-xs text-ink-3">Notes: {ref.clinical_notes}</p>
                )}

                {ref.response_note && (
                  <p className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 px-2.5 py-1.5 text-xs text-ink-2">
                    <span className="font-semibold text-ink">Specialist response: </span>
                    {ref.response_note}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                  {ref.from_facility_name && (
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        From {ref.from_facility_name}
                        {ref.to_facility_name ? ` → ${ref.to_facility_name}` : ""}
                      </span>
                    </span>
                  )}
                  {ref.referring_clinician_name && (
                    <span>Referred by {ref.referring_clinician_name}</span>
                  )}
                </div>
              </div>

              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-3">
                {formatTimestamp(ref.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
