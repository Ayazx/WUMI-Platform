import { Banner } from "@/components/ui/banner";
import { AdminWorkspace } from "@/components/workspaces/admin-workspace";
import { DoctorWorkspace } from "@/components/workspaces/doctor-workspace";
import { FallbackWorkspace } from "@/components/workspaces/fallback-workspace";
import { LabWorkspace } from "@/components/workspaces/lab-workspace";
import { NurseWorkspace } from "@/components/workspaces/nurse-workspace";
import { PharmacistWorkspace } from "@/components/workspaces/pharmacist-workspace";
import { SuperAdminWorkspace } from "@/components/workspaces/super-admin-workspace";
import { serverClaims } from "@/lib/auth/claims";
import {
  readFacilities,
  selectedFacility,
  selectedFacilityDetail,
} from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

/**
 * The workstation's front door at `/`.
 *
 * Renders the caller's dedicated role workspace directly on `/` (never redirecting
 * and never showing dead `"— Not open to this role"` tiles). Each workspace only
 * invokes RPCs its own role is authorized to call.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const [
    claims,
    {
      data: { user },
    },
    facilities,
    current,
    detail,
  ] = await Promise.all([
    serverClaims(supabase),
    supabase.auth.getUser(),
    readFacilities(supabase),
    selectedFacility(supabase),
    selectedFacilityDetail(supabase),
  ]);

  const email = user?.email ?? null;
  const aal = claims.aal ?? null;
  const facilityInfo = current
    ? {
        id: current.id,
        name: detail?.name ?? current.name,
        timezone: detail?.timezone ?? null,
      }
    : null;

  const effectiveRole = current?.role ?? claims.role ?? null;
  const isSuperAdmin =
    claims.role === "super_admin" || current?.role === "super_admin";

  const banner =
    sp.err === "facility_not_available" ? (
      <Banner tone="warn">
        That facility is no longer available to your account. Pick a current facility below.
      </Banner>
    ) : null;

  if (isSuperAdmin) {
    return (
      <div>
        {banner}
        <SuperAdminWorkspace
          facility={facilityInfo}
          facilities={facilities}
          email={email}
          aal={aal}
        />
      </div>
    );
  }

  if (!facilityInfo) {
    return (
      <div>
        {banner}
        <FallbackWorkspace
          hasMultipleFacilities={facilities.length > 1}
          email={email}
          role={effectiveRole}
          aal={aal}
        />
      </div>
    );
  }

  switch (effectiveRole) {
    case "nurse":
      return (
        <div>
          {banner}
          <NurseWorkspace
            supabase={supabase}
            facility={facilityInfo}
            email={email}
            aal={aal}
          />
        </div>
      );

    case "doctor":
      return (
        <div>
          {banner}
          <DoctorWorkspace
            supabase={supabase}
            facility={facilityInfo}
            email={email}
            aal={aal}
          />
        </div>
      );

    case "lab_technician":
    case "lab_admin":
      return (
        <div>
          {banner}
          <LabWorkspace
            supabase={supabase}
            facility={facilityInfo}
            role={effectiveRole}
            email={email}
            aal={aal}
          />
        </div>
      );

    case "pharmacist":
      return (
        <div>
          {banner}
          <PharmacistWorkspace
            supabase={supabase}
            facility={facilityInfo}
            email={email}
            aal={aal}
          />
        </div>
      );

    case "clinic_admin":
    case "hospital_admin":
      return (
        <div>
          {banner}
          <AdminWorkspace
            supabase={supabase}
            facility={facilityInfo}
            role={effectiveRole}
            email={email}
            aal={aal}
          />
        </div>
      );

    default:
      return (
        <div>
          {banner}
          <FallbackWorkspace
            hasMultipleFacilities={facilities.length > 1}
            email={email}
            role={effectiveRole}
            aal={aal}
          />
        </div>
      );
  }
}
