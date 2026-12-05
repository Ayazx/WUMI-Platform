import { connection } from "next/server";
import { isDemoTotpEnabled } from "@/lib/demo-totp";
import { DEMO_ACCOUNT_GROUPS, DEMO_PASSWORD } from "@/lib/auth/demo-personas";
import { DemoLoginHelper } from "@/components/demo-login-helper";
import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage() {
  await connection();
  return <LoginForm demo={isDemoTotpEnabled() ? <DemoLoginHelper groups={DEMO_ACCOUNT_GROUPS} password={DEMO_PASSWORD} /> : null} />;
}
