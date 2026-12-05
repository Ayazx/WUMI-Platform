import { connection } from "next/server";
import { isDemoTotpEnabled } from "@/lib/demo-totp";
import { MfaForm } from "./mfa-form";

export const instant = false;

export default async function MfaPage() {
  await connection();
  return <MfaForm demo={isDemoTotpEnabled()} />;
}
