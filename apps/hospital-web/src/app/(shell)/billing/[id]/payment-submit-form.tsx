"use client";

import { useState } from "react";
import { Banknote } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { recordPayment } from "../actions";
import { PAYMENT_METHODS } from "@/lib/payment-methods";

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
    <SectionCard
      title="Take payment"
      titleId="take-payment-heading"
      description="Record a full or partial payment against the remaining balance."
    >
      <form action={recordPayment} className="grid gap-4">
        <input type="hidden" name="invoiceId" value={invoiceId} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
            Amount
            <input
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              max={outstanding}
              defaultValue={outstanding}
              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
            Method
            <select
              name="method"
              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            >
              {Object.entries(PAYMENT_METHODS).map(([m, label]) => (
                <option key={m} value={m}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4 sm:col-span-2">
            Reference
            <input
              name="reference"
              placeholder="POS slip, transfer id…"
              className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
        </div>
        <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
          <Banknote className="h-4 w-4" aria-hidden="true" />
          <span>Record payment</span>
        </SubmitButton>
      </form>
    </SectionCard>
  );
}
