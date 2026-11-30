"use client";

import { useState } from "react";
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
}: {
  formId: string;
  requestId: string;
  expectedResultDigest: string | null;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  return (
    <form id={formId} action={action} className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="expectedResultDigest" value={expectedResultDigest ?? ""} />
      <input
        name="quantity"
        type="number"
        min="1"
        step="any"
        placeholder="qty"
        aria-label="Dispense quantity"
        className="w-16 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
      />
      <select
        name="quantityUnit"
        defaultValue="tablet"
        aria-label="Dispense unit"
        className="rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
      >
        {DISPENSE_UNITS.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
      <input
        name="stepupPassword"
        type="password"
        required
        placeholder="password"
        className="w-28 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
      />
      <input
        name="overrideNote"
        placeholder="note (optional)"
        aria-label="Optional note"
        className="w-36 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
      />
      <SubmitButton className="rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-surface">
        Dispense
      </SubmitButton>
    </form>
  );
}
