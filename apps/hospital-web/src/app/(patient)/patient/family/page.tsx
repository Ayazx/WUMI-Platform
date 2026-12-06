import { Banner } from "@/components/ui/banner";
import {
  FamilyCarePanel,
  type FamilyCaregiver,
  type FamilyDependent,
} from "@/components/patient/family-care-panel";
import { PageHeader } from "@/components/ui/page-header";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  createDependent,
  grantFamilyProxy,
  revokeFamilyProxy,
  setAdolescentConfidentiality,
} from "./actions";

export const instant = false;

type FamilyCareResponse = {
  dependents?: unknown;
  caregivers?: unknown;
};

function parseFamilyCare(raw: unknown): {
  dependents: FamilyDependent[];
  caregivers: FamilyCaregiver[];
} {
  if (!raw || typeof raw !== "object") {
    return { dependents: [], caregivers: [] };
  }
  const obj = raw as FamilyCareResponse;
  return {
    dependents: Array.isArray(obj.dependents)
      ? (obj.dependents as FamilyDependent[])
      : [],
    caregivers: Array.isArray(obj.caregivers)
      ? (obj.caregivers as FamilyCaregiver[])
      : [],
  };
}

export default async function PatientFamilyPage() {
  const supabase = await createServerSupabase();
  const res = await supabase.rpc("api_list_my_family_care").then(
    (r) => (r.error ? { data: null } : r),
    () => ({ data: null }),
  );

  const { dependents, caregivers } = parseFamilyCare(res.data);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Family and caregivers"
        subtitle="Manage records for people you care for and choose who can help with your own record."
      />

      {res.data == null ? (
        <Banner tone="warn">
          Your family and caregiver information could not be loaded. Refresh
          this page to try again.
        </Banner>
      ) : (
        <FamilyCarePanel
          dependents={dependents}
          caregivers={caregivers}
          createDependentAction={createDependent}
          grantProxyAction={grantFamilyProxy}
          revokeProxyAction={revokeFamilyProxy}
          setAdolescentConfidentialityAction={setAdolescentConfidentiality}
        />
      )}
    </div>
  );
}
