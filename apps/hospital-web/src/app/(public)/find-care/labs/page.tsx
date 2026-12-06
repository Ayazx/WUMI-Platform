import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical, Home, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { controlClass, fieldClass, primaryButtonClass } from "@/components/pharmacy/copy";
import { refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";
import { PublicShell } from "@/app/(public)/find-care/_components/public-shell";
import { publicClientKey } from "./client-key";

export const instant = false;

type LabCard = {
  slug: string; name: string; area: string | null; city: string | null; home_collection: boolean;
  tests_matched: number; verification: { registered_facility: boolean; verified_on: string | null } | null;
};
type SearchResult = { items: LabCard[]; next_cursor: string | null; directory_open: boolean };

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Find a lab", description: "Find a verified lab on Wumi, see its tests and book a visit or home sample collection." };
}

export default async function FindLabsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; home?: string; cursor?: string }>;
}) {
  const { q = "", city = "", home, cursor } = await searchParams;
  const supabase = await createAuthSupabase();
  const { data, error } = await supabase.rpc("api_public_search_labs", {
    p_query: q.trim() || null, p_city: city.trim() || null, p_home_collection: home === "1" ? true : null,
    p_test_code: null, p_cursor: cursor ?? null, p_limit: 20, p_client_key: await publicClientKey(),
  });
  const result = data as SearchResult | null;
  const more = result?.next_cursor
    ? `/find-care/labs?${new URLSearchParams({ q, city, ...(home === "1" ? { home: "1" } : {}), cursor: result.next_cursor })}`
    : null;

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-4xl">
      <PageHeader kicker="Find care" title="Find a lab"
        subtitle="Labs on Wumi are registered facilities checked by Wumi. See which tests each lab offers, how to prepare, and the price when the lab publishes it." />

      {result && !result.directory_open ? (
        <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />} title="Coming soon"
          description="The public lab directory opens once the first labs are checked. Signed-in patients can already see labs from their lab tests page."
          actionHref="/patient/lab-tests" actionLabel="Open my lab tests" />
      ) : (
        <>
          <form role="search" aria-label="Search labs" className="mb-6 grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
            <label className={fieldClass}>Test or lab name
              <input name="q" defaultValue={q} maxLength={80} placeholder="For example: blood sugar" className={controlClass} />
            </label>
            <label className={fieldClass}>City
              <input name="city" defaultValue={city} maxLength={80} placeholder="For example: Lahore" className={controlClass} />
            </label>
            <button type="submit" className={`${primaryButtonClass} min-h-11`}>Search</button>
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-2 sm:col-span-3">
              <input type="checkbox" name="home" value="1" defaultChecked={home === "1"} className="h-5 w-5" />
              Only labs that collect samples at home
            </label>
          </form>

          {error && <p role="alert" className="mb-4 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3 py-2 text-sm text-danger">{refusal(error.message)}</p>}

          {result && result.items.length === 0 ? (
            <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />} title="No labs match yet"
              description="Try a shorter test name or another city. If your doctor ordered a test, you can book it from your lab tests page." />
          ) : (
            <ul className="grid gap-3" aria-label="Labs">
              {result?.items.map((lab) => (
                <li key={lab.slug}>
                  <Link href={`/labs/${lab.slug}`}
                    className="block rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)] transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2">
                    <p className="text-base font-semibold text-ink">{lab.name}</p>
                    <p className="text-sm text-ink-3">{[lab.area, lab.city].filter(Boolean).join(", ") || "Location on request"}</p>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                      <span className="inline-flex items-center gap-1"><FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                        {lab.tests_matched} {lab.tests_matched === 1 ? "test" : "tests"}{q ? " match" : " offered"}</span>
                      {lab.home_collection && <span className="inline-flex items-center gap-1"><Home className="h-3.5 w-3.5" aria-hidden="true" />Home sample collection</span>}
                      {lab.verification?.verified_on && <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Registered facility, checked on {lab.verification.verified_on}</span>}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {more && <p className="mt-4"><Link href={more} className="text-sm font-semibold text-accent-ink underline">Show more labs</Link></p>}
          <p className="mt-8 text-xs leading-relaxed text-ink-3">
            A lab test is not a diagnosis. Discuss every result with a doctor. Wumi does not rank labs by payment or ratings.
          </p>
        </>
      )}
      </div>
    </PublicShell>
  );
}
