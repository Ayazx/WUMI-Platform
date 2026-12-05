import { AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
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
      <div className="print:hidden"><PageHeader
        kicker="Front desk"
        title="Register patient"
        subtitle="Enter the patient’s identity and contact details. Review any possible match before creating a record."
        backHref="/reception"
        backLabel="Back to patient search"
      /></div>

      {sp.err && (
        <div
          role="alert"
          className="mb-5 flex max-w-2xl items-start gap-2.5 rounded-[var(--radius-md)] border border-warn/35 bg-warn-surface px-4 py-3 text-sm font-medium text-warn shadow-[var(--lift-sm)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{refusal(sp.err)}</span>
        </div>
      )}

      <RegisterForm />
    </div>
  );
}
