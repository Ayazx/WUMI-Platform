"use client";

import { useState, type ReactNode } from "react";
import { evaluatePrescriptionSafety } from "@/lib/prescription-safety";
import { MarketMedicationPicker } from "@/components/market-medication-picker";
import type { MarketMedication } from "@/lib/market-medications";
import { SubmitButton } from "@/components/ui/submit-button";

type Medicine = { code: string; display: string };
type Props = {
  medications: Medicine[];
  encounterId: string;
  requestKey: string;
  allergies: string[];
  currentMedications: string[];
  historyAvailable: boolean;
  children: ReactNode;
  selectId?: string;
  overrideCheckboxId?: string;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";

function AllergyReview({ id, required }: { id: string; required: boolean }) {
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2 text-sm font-medium text-ink">
        <input
          id={id}
          type="checkbox"
          className="mt-1 accent-danger"
          name="allergyOverride"
          required={required}
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        I reviewed the allergy and alternatives and am documenting an override.
      </label>
      {confirmed && (
        <label className="grid gap-1 text-sm font-medium text-ink">
          Clinical reason for the override
          <textarea
            name="allergyOverrideReason"
            rows={2}
            required
            className={INPUT_CLASS}
          />
        </label>
      )}
    </div>
  );
}

export function PrescriptionSafetyPreview({
  medications,
  encounterId,
  requestKey,
  allergies,
  currentMedications,
  historyAvailable,
  children,
  selectId = "prescribe-medication",
  overrideCheckboxId = "prescribe-allergy-override",
}: Props) {
  const [value, setValue] = useState("");
  const [marketProduct, setMarketProduct] = useState<MarketMedication | null>(null);
  const genericMedicine = medications.find(
    (item) => item.code + "|" + item.display === value,
  );
  const medicine = marketProduct ?? genericMedicine;
  const selectedValue = marketProduct?.id ?? (genericMedicine ? value : "");
  const evaluation = medicine
    ? evaluatePrescriptionSafety(
        medicine.display,
        allergies,
        currentMedications,
      )
    : null;
  const allergyAlerts = evaluation?.allergyAlerts ?? [];
  const duplicates = evaluation?.duplicateAlerts ?? [];
  const reviewKey = JSON.stringify([
    selectedValue,
    allergyAlerts,
    duplicates,
    historyAvailable,
  ]);

  return (
    <>
      <MarketMedicationPicker
        encounterId={encounterId}
        selected={marketProduct}
        onSelect={(product) => {
          setMarketProduct(product);
          if (product) setValue("");
        }}
      />
      <div className="grid gap-1 text-sm font-medium text-ink">
        <label htmlFor={selectId}>Medicine</label>
        <p className="text-sm font-normal text-ink-2">Generic Wumi formulary. Choose this or a registered product above.</p>
        <select
          id={selectId}
          name="medication"
          value={marketProduct ? "" : value}
          required={!marketProduct}
          className={INPUT_CLASS}
          onChange={(event) => {
            setMarketProduct(null);
            setValue(event.target.value);
          }}
        >
          <option value="">
            {medications.length
              ? "Choose a formulary medicine"
              : "No formulary medicines available"}
          </option>
          {medications.map((item) => (
            <option key={item.code} value={item.code + "|" + item.display}>
              {item.display}
            </option>
          ))}
        </select>
      </div>
      {marketProduct && (
        <>
          <input type="hidden" name="productId" value={marketProduct.id} />
          <input type="hidden" name="productSignature" value={marketProduct.selectionSignature} />
          <input type="hidden" name="prescriptionRequestKey" value={requestKey} />
          <input type="hidden" name="route" value={marketProduct.route} />
          <label className="grid gap-1 text-sm font-medium text-ink">
            Dispense unit
            <input name="dispenseUnit" required maxLength={50} className={INPUT_CLASS} />
          </label>
          <label key={marketProduct.id} className="flex items-start gap-2 text-sm font-medium text-ink">
            <input type="checkbox" name="marketProductReviewed" required className="mt-1" />
            I reviewed this product, strength, formulation, and route of {marketProduct.route}.
          </label>
        </>
      )}
      {!marketProduct && (
        <label className="grid gap-1 text-sm font-medium text-ink">
          Route of administration
          <input name="route" required maxLength={100} className={INPUT_CLASS} />
        </label>
      )}
      <div aria-live="polite" aria-atomic="true" className="space-y-2">
        {!historyAvailable && (
          <p className="text-sm text-warn">
            The allergy or medication history is unavailable. Check the
            patient’s history before prescribing.
          </p>
        )}
        {allergyAlerts.length > 0 && (
          <div className="rounded-[var(--radius-sm)] border border-danger/50 bg-danger-surface p-3 text-danger">
            <h3 className="font-semibold">
              Allergy review required for {medicine?.display}
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {allergyAlerts.map((alert, index) => (
                <li key={index}>
                  {alert.kind === "cross_reactivity"
                    ? `Possible cross-reaction (${alert.drugClass}) with recorded allergy: ${alert.recordedAllergy}.`
                    : `Matches recorded allergy: ${alert.recordedAllergy}.`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {duplicates.length > 0 && (
          <div className="rounded-[var(--radius-sm)] border border-warn/50 bg-warn-surface p-3 text-warn">
            <h3 className="font-semibold">Possible duplicate therapy</h3>
            <p className="mt-1 text-sm">
              Already prescribed:{" "}
              {duplicates.map((alert) => alert.existingMedication).join(", ")}.
            </p>
          </div>
        )}
        {medicine &&
          historyAvailable &&
          !allergyAlerts.length &&
          !duplicates.length && (
            <p className="text-sm text-ink-2">
              No matches found in the recorded allergies or current medicines
              checked for {medicine.display}.
            </p>
          )}
      </div>
      {children}
      {medicine &&
        (allergyAlerts.length ? (
          <AllergyReview key={reviewKey} id={overrideCheckboxId} required />
        ) : (
          <details key={reviewKey} className="text-sm text-ink-2">
            <summary className="cursor-pointer font-medium">
              Document an allergy override
            </summary>
            <div className="mt-3">
              <AllergyReview id={overrideCheckboxId} required={false} />
            </div>
          </details>
        ))}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton
          disabled={!medicine}
          className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
        >
          Send prescription
        </SubmitButton>
        {medicine && (
          <span className="text-sm font-medium text-ink">
            {medicine.display}
          </span>
        )}
      </div>
    </>
  );
}
