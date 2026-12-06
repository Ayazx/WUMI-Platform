import { Suspense } from "react";
import { redirect } from "next/navigation";
import { WorkstationLoader } from "@/components/brand/workstation-loader";
import { Shell } from "@/components/shell";
import { serverClaims } from "@/lib/auth/claims";
import { readFacilitiesResult } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

async function StaffShellGate({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const [
    {
      data: { user },
    },
    claims,
    { facilities, error: facilitiesError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    serverClaims(supabase),
    readFacilitiesResult(),
  ]);

  const isSuperAdmin = claims.role === "super_admin";
  if (user && !isSuperAdmin && !facilitiesError && facilities.length === 0) {
    redirect("/patient");
  }

  const profile = user ? await supabase.from("patients").select("id").eq("user_id", user.id)
    .is("merged_into", null).limit(1).maybeSingle() : null;
  return <Shell hasPatientAccount={Boolean(profile?.data?.id)}>{children}</Shell>;
}

/** ADR-0016 S-1 — the shell mounts once for every protected staff route. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<WorkstationLoader full />}>
      <StaffShellGate>{children}</StaffShellGate>
    </Suspense>
  );
}
