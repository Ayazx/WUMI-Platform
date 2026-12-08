import Link from "next/link";
import { IdCard } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatTimestamp } from "@/lib/clinic-time";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { completeInPersonClaim } from "./actions";

export const instant = false;

type PendingClaim = {
  claim_assist_id: string;
  patient_id: string;
  app_id: string;
  display_name_masked: string | null;
  requested_at: string;
};

export default async function ReceptionClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; after?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const { data, error } = facility
    ? await supabase.rpc("api_list_pending_in_person_claims", {
        p_facility_id: facility.organization_id,
        p_cursor: sp.after ?? null,
        p_limit: 25,
      })
    : { data: null, error: null };
  const page = (data ?? { items: [], next_cursor: null }) as { items: PendingClaim[]; next_cursor: string | null };

  return (
    <div>
      <PageHeader
        kicker="Front desk"
        title="Record claims"
        subtitle="Patients who asked you to link their Wumi account to the record your clinic made. Check their original ID first."
      />

      {sp.ok === "linked" && <Banner>Account linked. The patient will see their record the next time they open Wumi.</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {error && <Banner tone="warn">{refusal(error.message)}</Banner>}
      {!facility && <Banner tone="warn">Choose a facility first.</Banner>}

      <SectionCard title="Waiting for an ID check" titleId="claims-heading" noPadding>
        {page.items.length === 0 ? (
          <EmptyState
            icon={<IdCard className="h-4 w-4" aria-hidden="true" />}
            title="No one is waiting"
            description="When a patient chooses “Verify me at reception” for a record your clinic made, they appear here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {page.items.map((claim) => (
              <li key={claim.claim_assist_id} className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{claim.display_name_masked ?? "Patient"}</p>
                  <p className="font-mono text-xs tabular-nums text-ink-3">
                    {claim.app_id} · asked {formatTimestamp(claim.requested_at)}
                  </p>
                </div>
                <form action={completeInPersonClaim} className="mt-3 space-y-3">
                  <input type="hidden" name="claimAssistId" value={claim.claim_assist_id} />
                  <input type="hidden" name="requestId" value={crypto.randomUUID()} />
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-ink-2">Original document you checked</legend>
                    <div className="flex flex-wrap gap-4 text-sm text-ink">
                      {[
                        ["cnic_original", "CNIC"],
                        ["b_form", "B-form"],
                        ["passport", "Passport"],
                      ].map(([value, label]) => (
                        <label key={value} className="inline-flex min-h-11 items-center gap-2">
                          <input type="checkbox" name="documentsSeen" value={value} className="h-4 w-4" />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="photoMatch" value="yes" required className="h-4 w-4" />
                    The photo on the document matches the person in front of me
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <SubmitButton className="min-h-11 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                      Link account to this record
                    </SubmitButton>
                    <Link href={`/patients/${claim.patient_id}`} className="text-xs font-medium text-accent-ink underline-offset-4 hover:underline">
                      Open the record to compare details
                    </Link>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {page.next_cursor && (
        <Link
          href={`/reception/claims?after=${encodeURIComponent(page.next_cursor)}`}
          className="mt-4 inline-flex text-sm font-medium text-accent-ink underline-offset-4 hover:underline"
        >
          Show more
        </Link>
      )}
    </div>
  );
}
