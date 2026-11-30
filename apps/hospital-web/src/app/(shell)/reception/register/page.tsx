import { refusal } from "@/lib/errors";
import { RegisterForm } from "./register-form";

export const instant = false;

/**
 * P-08 receptionist patient registration — uses the same authoritative RPC as mobile.
 * Mobile warnings/gaps were reconciled by design: shared DB register RPC, provider-only authorization.
 */
export default async function ReceptionRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div>
      <h1 className="text-2xl font-semibold">Register patient</h1>
      <p className="mt-1 mb-6 max-w-2xl text-sm text-ink-3">
        Same authoritative backend as mobile. A possible match is a warning only — never a merge.
      </p>
      {sp.err && (
        <p className="mb-4 max-w-xl text-sm text-warn" role="alert">
          {refusal(sp.err)}
        </p>
      )}
      <RegisterForm />
    </div>
  );
}
