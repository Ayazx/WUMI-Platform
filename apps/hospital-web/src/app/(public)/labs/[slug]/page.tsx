import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Home, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { createAuthSupabase } from "@/lib/supabase/server";
import { PublicShell } from "@/app/(public)/find-care/_components/public-shell";
import { formatPrice } from "../../../(patient)/patient/lab-tests/lab-booking.mjs";
import { publicClientKey } from "../../find-care/labs/client-key";

export const instant = false;

type Offering = {
  offering_id: string; name: string; loinc_code: string; specimen: string; preparation: string | null;
  turnaround_hours: number | null; price_minor: number | null; currency: string | null; home_collection: boolean;
  requires_order: "always" | "never" | "lab_policy"; self_order_available: boolean;
};
type Lab = {
  slug: string; name: string; address: { area: string | null; city: string | null; province: string | null };
  verification: { registered_facility: boolean; verified_on: string | null } | null;
  home_collection_areas: { city: string; areas: string[]; fee_minor: number; currency: string; hours: string | null }[];
  offerings: Offering[];
};

async function loadLab(slug: string): Promise<Lab | null> {
  const supabase = await createAuthSupabase();
  const { data, error } = await supabase.rpc("api_public_get_lab", { p_slug: slug, p_client_key: await publicClientKey() });
  if (error) {
    if (/listing_not_found|invalid_argument/.test(error.message)) return null;
    throw new Error("lab_profile_unavailable");
  }
  return data as Lab;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const lab = await loadLab((await params).slug);
  if (!lab) return { title: "Lab not found", robots: { index: false } };
  return { title: lab.name, description: `Tests offered at ${lab.name}${lab.address.city ? `, ${lab.address.city}` : ""}, with preparation and prices.` };
}

function turnaround(hours: number | null) {
  if (!hours) return null;
  return hours < 48 ? `Results in about ${hours} hours` : `Results in about ${Math.round(hours / 24)} days`;
}

export default async function LabProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lab = await loadLab(slug);
  if (!lab) notFound();
  const place = [lab.address.area, lab.address.city, lab.address.province].filter(Boolean).join(", ");

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-4xl space-y-5">
      <PageHeader kicker="Lab" title={lab.name} subtitle={place || undefined} backHref="/find-care/labs" backLabel="All labs"
        actions={<Link href={`/patient/lab-tests/book?lab=${lab.slug}`}
          className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
          Book a test</Link>} />

      {lab.verification?.verified_on && (
        <p className="inline-flex items-center gap-2 text-sm text-ink-2">
          <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
          Registered facility, checked by Wumi on {lab.verification.verified_on}
        </p>
      )}

      <SectionCard title="Tests" titleId="tests"
        description="Tests marked “Doctor's order needed” can be booked from the tests your doctor ordered. Bring the order or open it in your Wumi account.">
        {lab.offerings.length === 0 ? (
          <EmptyState title="No tests listed right now" description="This lab has not published any tests yet. Check again later." />
        ) : (
          <ul className="divide-y divide-line" aria-label="Tests at this lab">
            {lab.offerings.map((o) => (
              <li key={o.offering_id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">{o.name}</p>
                  <p className="text-sm font-semibold tabular-nums text-ink">{formatPrice(o.price_minor, o.currency ?? "PKR") ?? "Ask the lab for the price"}</p>
                </div>
                <p className="text-sm text-ink-3">Sample: {o.specimen}{turnaround(o.turnaround_hours) ? ` · ${turnaround(o.turnaround_hours)}` : ""}</p>
                {o.preparation && <p className="mt-1 text-sm text-ink-2"><span className="font-medium">How to prepare:</span> {o.preparation}</p>}
                <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                  <span>{o.self_order_available ? "Book online without an order" : "Doctor's order needed"}</span>
                  {o.home_collection && <span className="inline-flex items-center gap-1"><Home className="h-3.5 w-3.5" aria-hidden="true" />Home collection</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Home sample collection" titleId="home-collection">
        {lab.home_collection_areas.length === 0 ? (
          <p className="text-sm text-ink-3">This lab does not collect samples at home. Visit the lab instead.</p>
        ) : (
          <ul className="space-y-2 text-sm text-ink-2">
            {lab.home_collection_areas.map((a) => (
              <li key={a.city}>
                <span className="font-semibold text-ink">{a.city}</span>
                {a.areas.length > 0 ? `: ${a.areas.join(", ")}` : ": all areas"}
                {` · Visit fee ${formatPrice(a.fee_minor, a.currency)}`}
                {a.hours && <>{" · "}<span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{a.hours}</span></>}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <p className="text-xs leading-relaxed text-ink-3">
        A lab test is not a diagnosis. Discuss every result with a doctor. If you feel very unwell, go to the nearest emergency department now.
      </p>
      </div>
    </PublicShell>
  );
}
