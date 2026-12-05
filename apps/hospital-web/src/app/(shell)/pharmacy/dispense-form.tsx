"use client";

import { useState } from "react";
import { Pill } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";

const DISPENSE_UNITS = [
  "tablet",
  "capsule",
  "ml",
  "vial",
  "ampoule",
  "sachet",
  "bottle",
  "pack",
  "unit",
];

export function DispenseForm({
  formId,
  requestId,
  expectedResultDigest,
  balance,
  dispenseUnit,
  action,
  hasMajorFindings = false,
}: {
  formId: string;
  requestId: string;
  expectedResultDigest: string;
  balance: number | null;
  dispenseUnit: string | null;
  action: (formData: FormData) => void | Promise<void>;
  hasMajorFindings?: boolean;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const fieldClass = "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
  return (
    <form
      id={formId}
      action={action}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input
        type="hidden"
        name="expectedResultDigest"
        value={expectedResultDigest ?? ""}
      />
      <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">Quantity
        <input name="quantity" type="number" min="0" step="any" required defaultValue={balance ?? ""} max={balance ?? undefined}
          placeholder="Enter quantity" aria-label="Dispense quantity" className={fieldClass} />
      </label>
      <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">Unit
        <select name="quantityUnit" required defaultValue={dispenseUnit ?? ""} aria-label="Dispense unit" className={fieldClass}>
          <option value="" disabled>Choose a dispense unit</option>
          {dispenseUnit && !DISPENSE_UNITS.includes(dispenseUnit) && <option value={dispenseUnit}>{dispenseUnit}</option>}
          {DISPENSE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">
        {hasMajorFindings ? "Clinical rationale (optional)" : "Note (optional)"}
        <input name="overrideNote" className={fieldClass} />
      </label>
      <div className="grid min-w-0 content-start gap-1 text-sm text-ink-2">
        <label htmlFor={`${formId}-password`}>Your password</label>
        <PasswordInput id={`${formId}-password`} name="stepupPassword" required autoComplete="current-password"
          placeholder="password" aria-label="Password to dispense" className={fieldClass} />
      </div>
      <SubmitButton className="w-fit inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
        <Pill className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Dispense</span>
      </SubmitButton>
    </form>
  );
}
