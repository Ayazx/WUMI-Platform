import { connection } from "next/server";
import { isDemoTotpEnabled, isDentalDemoEnabled } from "@/lib/demo-totp";
import { DEMO_ACCOUNT_GROUPS, DEMO_PASSWORD, DENTAL_DEMO_GROUP } from "@/lib/auth/demo-personas";
import { DemoLoginHelper } from "@/components/demo-login-helper";
import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage() {
  await connection();
  const groups = isDentalDemoEnabled() ? [...DEMO_ACCOUNT_GROUPS, DENTAL_DEMO_GROUP] : DEMO_ACCOUNT_GROUPS;
  return <LoginForm demo={isDemoTotpEnabled() ? <DemoLoginHelper groups={groups} password={DEMO_PASSWORD} /> : null} />;
}
