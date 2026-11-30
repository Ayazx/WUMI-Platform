import Link from "next/link";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { refusal } from "@/lib/errors";
import { ReceptionLookup } from "./lookup-client";

export const instant = false;

export default async function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const organizationId = (await selectedFacility(supabase))?.organization_id ?? null;

  const { data: serviceRows, error: servicesError } = organizationId
    ? await supabase.rpc("api_list_identity_services", { p_organization_id: organizationId })
    : { data: [] as unknown[], error: null };
  const services = (serviceRows ?? []) as {
    service_code: string;
    provider_name: string;
    usable: boolean;
  }[];
  const usableService = services.find((s) => s.usable) ?? null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Patient lookup</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-3">
            Scan a health card, or type the 13 digits of a CNIC. This desk shows who the patient is
            — name, sex, year of birth and whether their app is active. It never shows the chart.
          </p>
        </div>
        <Link
          href="/reception/register"
          className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm text-ink-2 hover:bg-raised"
        >
          Register new patient →
        </Link>
      </div>

      {servicesError && <Banner tone="warn">{refusal(servicesError.message)}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "pending" && (
        <Banner tone="warn">
          Sent to {usableService?.provider_name ?? "the provider"}. It has not answered yet — the
          record stays pending until a result is recorded.
        </Banner>
      )}

      <ReceptionLookup
        organizationId={organizationId}
        usableService={
          usableService
            ? {
                service_code: usableService.service_code,
                provider_name: usableService.provider_name,
              }
            : null
        }
      />
    </div>
  );
}
