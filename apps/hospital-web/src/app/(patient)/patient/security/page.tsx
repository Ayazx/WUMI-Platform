import { AccountSecurity } from "./account-security";

export const instant = false;

export default function PatientSecurityPage({ searchParams }: {
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  return <AccountSecurity searchParams={searchParams} surface="patient" />;
}
