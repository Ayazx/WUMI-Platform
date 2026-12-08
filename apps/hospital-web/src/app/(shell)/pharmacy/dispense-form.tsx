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

export type DispensableLot = {
  id: string;
  lot_number: string;
  expiry_date: string;
  quantity_on_hand: number;
  unit: string;
  product: string | null;
};

export function DispenseForm({
  formId,
  requestId,
  expectedResultDigest,
  balance,
  dispenseUnit,
  action,
  hasMajorFindings = false,
  lots = [],
  tracksStock = false,
}: {
  formId: string;
  requestId: string;
  expectedResultDigest: string;
  balance: number | null;
  dispenseUnit: string | null;
  action: (formData: FormData) => void | Promise<void>;
  hasMajorFindings?: boolean;
  lots?: DispensableLot[];
  tracksStock?: boolean;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [lotId, setLotId] = useState(lots[0]?.id ?? "");
  const [handover, setHandover] = useState("patient");
  // With stock on record the medicine comes from a lot, so the unit is the lot's (Matrix D92).
  const lot = lots.find((l) => l.id === lotId);

  const fieldClass = "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
  if (tracksStock && lots.length === 0) {
    return (
      <p className="rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-4 py-3 text-sm text-warn">
        No stock of this medicine is on record here. Receive it under Stock, lots and recalls, or hold the prescription for stock below.
      </p>
    );
  }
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
      {lots.length > 0 ? <>
        <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2 sm:col-span-2">Stock lot
          <select name="lotId" required value={lotId} onChange={(e) => setLotId(e.target.value)} className={fieldClass}>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.lot_number} · exp {l.expiry_date} · {l.quantity_on_hand} {l.unit}
              </option>
            ))}
          </select>
        </label>
        <input type="hidden" name="quantityUnit" value={lot?.unit ?? ""} />
      </> : (
        <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">Unit
          <select name="quantityUnit" required defaultValue={dispenseUnit ?? ""} aria-label="Dispense unit" className={fieldClass}>
            <option value="" disabled>Choose a dispense unit</option>
            {dispenseUnit && !DISPENSE_UNITS.includes(dispenseUnit) && <option value={dispenseUnit}>{dispenseUnit}</option>}
            {DISPENSE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
      )}
      <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">
        {hasMajorFindings ? "Clinical rationale (optional)" : "Note (optional)"}
        <input name="overrideNote" className={fieldClass} />
      </label>
      <div className="grid min-w-0 content-start gap-1 text-sm text-ink-2">
        <label htmlFor={`${formId}-password`}>Your password</label>
        <PasswordInput id={`${formId}-password`} name="stepupPassword" required autoComplete="current-password"
          placeholder="password" aria-label="Password to dispense" className={fieldClass} />
      </div>
      {lots.length > 0 && <>
        <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">Handed to
          <select name="handoverRecipient" value={handover} onChange={(e) => setHandover(e.target.value)} className={fieldClass}>
            <option value="patient">The patient</option>
            <option value="proxy">Family member or carer</option>
          </select>
        </label>
        {handover === "proxy" && (
          <label className="grid min-w-0 content-start gap-1 text-sm text-ink-2">Relationship to the patient
            <input name="proxyRelationship" required minLength={2} maxLength={120} placeholder="e.g. son" className={fieldClass} />
          </label>
        )}
        <label className="flex min-w-0 items-start gap-2 text-sm text-ink-2 sm:col-span-2">
          <input type="checkbox" name="counselingConfirmed" value="yes" required className="mt-0.5 h-4 w-4 shrink-0" />
          I counselled the patient (or the person collecting) on how to take this medicine.
        </label>
      </>}
      <div className="sm:col-span-2 lg:col-span-4">
      <SubmitButton className="w-fit inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
        <Pill className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Dispense</span>
      </SubmitButton>
      </div>
    </form>
  );
}
