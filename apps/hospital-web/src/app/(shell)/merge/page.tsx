import { ReviewForm } from "@/components/ui/review-form";
import { AlertTriangle, GitMerge, ShieldAlert } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { mergeRecords } from "./actions";

/**
 * The merge desk (ADR-0012). Its own route because the role that may merge — a facility
 * administrator — has no treatment relationship, so it cannot open the patient record this would
 * otherwise sit on. Two app ids, one reason, and the database decides.
 */

// Next 16 + cacheComponents: this route reads a permission and searchParams, so it cannot prerender.
export const instant = false;

export default async function MergePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) {
    return <Banner tone="danger">{refusal("not_authorized")}</Banner>;
  }

  const { data: allowed, error } = await supabase.rpc("api_has_permission", {
    p_permission: "patient.merge",
    p_facility_id: facility.organization_id,
  });

  if (error) {
    return <Banner tone="danger">{refusal(error.message)}</Banner>;
  }

  if (!allowed) {
    return (
      <div>
        <PageHeader
          kicker="Patient records"
          title="Merging records is not open to you"
          backHref="/"
          backLabel="Back to the overview"
        />
        <SectionCard>
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="Administrator permission required"
            description="A merge joins two records for one person, so it is limited to facility administrators. Ask one of them; they will need both app ids and the reason the records are the same person."
            actionHref="/"
            actionLabel="Back to the overview"
          />
        </SectionCard>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="Patient records"
        title="Merge two records for one person"
        subtitle={`${facility.name} · Join duplicate patient charts by relationship without deleting clinical history.`}
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok && (
        <Banner tone="success">
          Merged. The duplicate now opens {sp.ok}; its visits and identifiers show on that chart.
        </Banner>
      )}

      <div className="mb-6 flex max-w-2xl items-start gap-3 rounded-[var(--radius-md)] border border-warn/35 bg-warn-surface px-4 py-3.5 text-sm leading-relaxed text-warn">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0">
          The record you keep will show visits and identifiers from both charts. The clinical
          history of each record is preserved.
        </p>
      </div>

      <SectionCard
        title="Duplicate merge request"
        titleId="merge-form-heading"
        description="Provide both patient App IDs and the verified reason they represent the same person."
        className="max-w-2xl"
      >
        <ReviewForm
          action={mergeRecords}
          title="Review patient record merge"
          description="Check both App IDs before linking these records. Staff will use the record marked to keep."
          confirmLabel="Confirm merge"
          fields={[
            ["survivorAppId", "Record to keep"],
            ["duplicateAppId", "Record to merge"],
            ["reason", "Reason"],
          ]}
          className="grid gap-4"
        >
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
            Record to keep (App ID)
            <input
              name="survivorAppId"
              required
              placeholder="WMH-…"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
            Record to merge (App ID)
            <input
              name="duplicateAppId"
              required
              placeholder="WMH-…"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
            How did you confirm these records belong to one person?
            <textarea
              name="reason"
              required
              rows={3}
              placeholder="Same CNIC, name misspelt at the second desk"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
          <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            <span>Review merge</span>
          </SubmitButton>
        </ReviewForm>
      </SectionCard>
    </div>
  );
}
