import { AccountSecurity } from "@/app/(patient)/patient/security/account-security";

export const instant = false;

export default function StaffProfilePage({ searchParams }: {
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  return <AccountSecurity searchParams={searchParams} surface="staff" />;
}
