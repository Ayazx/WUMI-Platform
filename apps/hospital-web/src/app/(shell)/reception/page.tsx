import Link from "next/link";
import { UserPlus } from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { publicErrorCode, refusal } from "@/lib/errors";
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
      <PageHeader
        kicker="Front desk"
        title="Find a patient"
        subtitle="Check the patient’s identity before opening a chart or booking a visit."
        actions={
          <Link
            href="/reception/register"
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
          >
            <UserPlus className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            <span>Register new patient</span>
          </Link>
        }
      />

      {servicesError && publicErrorCode(servicesError.message) !== "not_authorized" && (
        <Banner tone="warn">External identity verification options could not be loaded.</Banner>
      )}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "arrived" && <Banner>Patient checked in to the waiting room.</Banner>}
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
