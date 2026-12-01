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
  action,
  hasMajorFindings = false,
}: {
  formId: string;
  requestId: string;
  expectedResultDigest: string | null;
  action: (formData: FormData) => void | Promise<void>;
  hasMajorFindings?: boolean;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  return (
    <form
      id={formId}
      action={action}
      className="flex flex-wrap items-center gap-1.5"
    >
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input
        type="hidden"
        name="expectedResultDigest"
        value={expectedResultDigest ?? ""}
      />
      <input
        name="quantity"
        type="number"
        min="1"
        step="any"
        placeholder="qty"
        aria-label="Dispense quantity"
        className="w-16 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2 py-1.5 font-mono text-xs text-ink placeholder:text-ink-4 tabular-nums"
      />
      <select
        name="quantityUnit"
        defaultValue="tablet"
        aria-label="Dispense unit"
        className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2 py-1.5 text-xs text-ink"
      >
        {DISPENSE_UNITS.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
      <PasswordInput
        name="stepupPassword"
        required
        placeholder="password"
        aria-label="Password to dispense"
        className={`w-32 rounded-[var(--radius-sm)] border bg-sunken px-2 py-1.5 text-xs text-ink placeholder:text-ink-4 ${
          hasMajorFindings ? "border-warn/60" : "border-line-strong"
        }`}
      />
      <input
        name="overrideNote"
        placeholder={
          hasMajorFindings ? "Override clinical rationale" : "note (optional)"
        }
        aria-label={
          hasMajorFindings
            ? "Override clinical rationale (optional)"
            : "Optional note"
        }
        className={`rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs text-ink ${
          hasMajorFindings
            ? "w-44 border-warn/60 bg-warn-surface/25 placeholder:text-ink-3"
            : "w-36 border-line-strong bg-sunken placeholder:text-ink-4"
        }`}
      />
      <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
        <Pill className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Dispense</span>
      </SubmitButton>
    </form>
  );
}
