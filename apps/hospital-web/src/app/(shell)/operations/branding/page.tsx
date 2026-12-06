import Image from "next/image";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacility, readCachedDashboardCapabilities } from "@/lib/facility-context";
import { readFacilityBranding } from "@/lib/facility-branding";
import { createServerSupabase } from "@/lib/supabase/server";
import { saveFacilityBranding } from "./actions";

export const instant = false;

export default async function FacilityBrandingPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const client = await createServerSupabase();
  const facility = await selectedFacility(client);
  const caps = facility ? await readCachedDashboardCapabilities(facility.id) : null;
  const { status } = await searchParams;
  if (!facility || !caps?.operations) return <Banner tone="warn">Select a facility you administer to manage its branding.</Banner>;
  const { branding, available } = await readFacilityBranding(client, facility.id);
  return <div className="space-y-6">
    <PageHeader title="Facility branding" subtitle={facility.name} />
    {status === "saved" && <Banner>Facility branding saved.</Banner>}
    {status === "invalid" && <Banner tone="warn">Choose a supported theme and a PNG logo up to 512 × 512 pixels and 128 KB. To remove the existing logo, leave the upload field empty.</Banner>}
    {status === "denied" && <Banner tone="warn">The change could not be saved. Check your facility access or try again later.</Banner>}
    {!available ? <Banner tone="warn">Facility branding is currently unavailable.</Banner> :
      <SectionCard title="Logo and default theme" titleId="facility-branding"
        description="The logo appears in the staff workstation. Staff can still choose a personal theme.">
        <form action={saveFacilityBranding} className="max-w-lg space-y-5">
          {branding?.has_logo && <Image unoptimized src={`/api/facility-logo?facility=${facility.id}&v=${branding.revision}`} width={80} height={80}
            alt={`${facility.name} logo`} className="size-20 rounded-[var(--radius-sm)] border border-line bg-raised object-contain" />}
          <label className="block text-sm font-medium">Logo (PNG, up to 512 × 512 and 128 KB)
            <input type="file" name="logo" accept="image/png" className="mt-2 block w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken p-2 text-sm" />
          </label>
          {branding?.has_logo && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="remove" /> Remove current logo
          </label>}
          <label className="block text-sm font-medium">Default theme
            <select name="theme" defaultValue={branding?.theme ?? ""} className="mt-2 block w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken p-2 text-sm">
              <option value="">Wumi default</option>
              <option value="dark">Lagoon Ink</option>
              <option value="light">Clinic Paper</option>
              <option value="sky">Sky Clinical</option>
              <option value="navy">Teal · Navy · Gold</option>
            </select>
          </label>
          <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">Save branding</SubmitButton>
        </form>
      </SectionCard>}
  </div>;
}
