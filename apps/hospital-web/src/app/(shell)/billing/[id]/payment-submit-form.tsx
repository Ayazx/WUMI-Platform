"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { recordPayment } from "../actions";

/**
 * Client wrapper for payment submission so the idempotency key is generated once
 * per mounted payment intent and preserved across failed-submission retry redirects (G-32/G-78).
 */
export function PaymentSubmitForm({
  invoiceId,
  outstanding,
}: {
  invoiceId: string;
  outstanding: number;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  return (
    <form action={recordPayment} className="rounded-xl border border-line bg-raised p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
        Take payment
      </h2>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Amount
          <input
            name="amount"
            type="number"
            step="0.01"
            min="0.01"
            max={outstanding}
            defaultValue={outstanding}
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Method
          <select
            name="method"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
          >
            {["cash", "card", "bank_transfer", "wallet", "other"].map((m) => (
              <option key={m} value={m}>
                {m.replace("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4 sm:col-span-2">
          Reference
          <input
            name="reference"
            placeholder="POS slip, transfer id…"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
          />
        </label>
      </div>
      <SubmitButton className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
        Record payment
      </SubmitButton>
    </form>
  );
}
