import { ResetPasswordForm } from "./reset-password-form";

export const instant = false;

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ code?: string; sb_flow_id?: string }> }) {
  const { code, sb_flow_id: flowId } = await searchParams;
  return <ResetPasswordForm recoveryCode={typeof code === "string" ? code : ""} flowId={typeof flowId === "string" ? flowId : ""} />;
}
