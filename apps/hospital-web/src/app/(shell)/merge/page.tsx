import Link from "next/link";
import { Banner } from "@/components/ui/banner";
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
  });

  if (error) {
    return <Banner tone="danger">{refusal(error.message)}</Banner>;
  }

  if (!allowed) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Merging records is not open to you</h1>
        <p className="mt-2 max-w-prose text-sm text-ink-2">
          A merge joins two records for one person, so it is limited to facility administrators. Ask
          one of them; they will need both app ids and the reason the records are the same person.
        </p>
        <Link href="/" className="mt-6 inline-block text-sm text-accent-ink underline">
          Back to the overview
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">Merge two records for one person</h1>
      <p className="mt-2 max-w-prose text-sm text-ink-2">
        Nothing is deleted and no visit moves. The duplicate keeps its own rows, and the surviving
        chart shows them. The other way round is one column, so an administrator can separate the two
        again if this turns out to be two people.
      </p>

      {(sp.ok || sp.err) && (
        <p
          role="status"
          className={
            sp.err
              ? "mt-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn"
              : "mt-6 rounded-lg border border-accent/30 bg-accent-surface/40 px-3 py-2 text-sm text-accent-ink"
          }
        >
          {sp.err
            ? refusal(sp.err)
            : `Merged. The duplicate now opens ${sp.ok}; its visits and identifiers show on that chart.`}
        </p>
      )}

      <form action={mergeRecords} className="mt-6 grid max-w-xl gap-3">
        <label className="text-sm text-ink-2">
          Surviving record (app id)
          <input
            name="survivorAppId"
            required
            placeholder="WMH-…"
            className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm text-ink-2">
          Duplicate to merge into it (app id)
          <input
            name="duplicateAppId"
            required
            placeholder="WMH-…"
            className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm text-ink-2">
          Why are these one person?
          <textarea
            name="reason"
            required
            rows={3}
            placeholder="Same CNIC, name misspelt at the second desk"
            className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
        </label>
        <SubmitButton className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
          Merge duplicate
        </SubmitButton>
      </form>
    </div>
  );
}
