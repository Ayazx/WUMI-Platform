"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { evaluatePrescriptionSafety } from "@/lib/prescription-safety";

type PrescriptionSafetyPreviewProps = {
  allergies: string[];
  currentMedications: string[];
  selectId?: string;
  overrideCheckboxId?: string;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

function extractDisplayFromSelectValue(value: string): string {
  const idx = value.indexOf("|");
  return idx >= 0 ? value.slice(idx + 1).trim() : value.trim();
}

export function PrescriptionSafetyPreview({
  allergies,
  currentMedications,
  selectId = "prescribe-medication",
  overrideCheckboxId = "prescribe-allergy-override",
}: PrescriptionSafetyPreviewProps) {
  const [typedMedication, setTypedMedication] = useState("");
  const [selectedMedication, setSelectedMedication] = useState("");
  const [allergyAcknowledged, setAllergyAcknowledged] = useState(false);

  useEffect(() => {
    const selectEl = document.getElementById(selectId) as HTMLSelectElement | null;
    if (!selectEl) return;

    const syncFromSelect = () => {
      setSelectedMedication(extractDisplayFromSelectValue(selectEl.value));
      setAllergyAcknowledged(false);
    };

    syncFromSelect();
    selectEl.addEventListener("change", syncFromSelect);
    return () => {
      selectEl.removeEventListener("change", syncFromSelect);
    };
  }, [selectId]);

  const activeDraft = typedMedication.trim() || selectedMedication;

  const evaluation = useMemo(
    () => evaluatePrescriptionSafety(activeDraft, allergies, currentMedications),
    [activeDraft, allergies, currentMedications],
  );

  const hasAllergyAlert = evaluation.allergyAlerts.length > 0;
  const hasDuplicateAlert = evaluation.duplicateAlerts.length > 0;

  function handleDraftInputChange(value: string) {
    setTypedMedication(value);
    setAllergyAcknowledged(false);

    // If the typed text clearly matches a formulary option, keep the select aligned
    // when the user is actively typing a medication name.
    const needle = value.trim().toLowerCase();
    if (needle.length >= 4) {
      const selectEl = document.getElementById(selectId) as HTMLSelectElement | null;
      if (selectEl) {
        const match = Array.from(selectEl.options).find((opt) =>
          extractDisplayFromSelectValue(opt.value).toLowerCase().includes(needle.split(/\s+/)[0]),
        );
        if (match && selectEl.value !== match.value) {
          selectEl.value = match.value;
          setSelectedMedication(extractDisplayFromSelectValue(match.value));
        }
      }
    }
  }

  function handleAcknowledgeToggle(checked: boolean) {
    setAllergyAcknowledged(checked);
    const overrideEl = document.getElementById(
      overrideCheckboxId,
    ) as HTMLInputElement | null;
    if (overrideEl) {
      overrideEl.checked = checked;
    }
  }

  return (
    <div className="space-y-2.5">
      <div>
        <label
          htmlFor="prescribe-medication-draft"
          className="mb-1 block text-xs font-medium text-ink-3"
        >
          Live allergy &amp; duplicate safety check
        </label>
        <input
          id="prescribe-medication-draft"
          name="medicationDraftPreview"
          type="text"
          value={typedMedication}
          onChange={(e) => handleDraftInputChange(e.target.value)}
          placeholder="Type drug name (e.g. Amoxicillin 500mg) to check allergies & duplicates…"
          autoComplete="off"
          className={INPUT_CLASS}
        />
      </div>

      {hasAllergyAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-[var(--radius-sm)] border border-danger/50 bg-danger-surface p-3.5 text-danger shadow-[var(--lift-sm)]"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.06em]">
                Allergy Cross-Reactivity Alert
              </p>
              <ul className="space-y-1 text-xs leading-relaxed">
                {evaluation.allergyAlerts.map((alert, idx) => (
                  <li key={`${alert.recordedAllergy}-${alert.matchedTerm}-${idx}`}>
                    {alert.kind === "cross_reactivity" ? (
                      <>
                        Draft medication <strong className="font-semibold">{activeDraft}</strong>{" "}
                        belongs to the <strong className="font-semibold">{alert.drugClass}</strong>{" "}
                        class, which cross-reacts with the patient&apos;s recorded{" "}
                        <strong className="font-semibold">{alert.recordedAllergy}</strong> allergy.
                      </>
                    ) : (
                      <>
                        Draft medication <strong className="font-semibold">{activeDraft}</strong>{" "}
                        directly matches the patient&apos;s recorded{" "}
                        <strong className="font-semibold">{alert.recordedAllergy}</strong> allergy.
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-[var(--radius-sm)] border border-danger/35 bg-raised/70 px-2.5 py-2 text-xs font-medium text-ink">
                <input
                  id="allergy-safety-ack"
                  type="checkbox"
                  checked={allergyAcknowledged}
                  onChange={(e) => handleAcknowledgeToggle(e.target.checked)}
                  className="mt-0.5 accent-danger"
                />
                <span>
                  I acknowledge this allergy cross-reactivity alert and have reviewed safer
                  alternatives (documented override reason required below if proceeding).
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {hasDuplicateAlert && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-[var(--radius-sm)] border border-warn/45 bg-warn-surface p-3 text-warn shadow-[var(--lift-sm)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.06em]">
                Duplicate Therapy Alert
              </p>
              <p className="text-xs leading-relaxed">
                Patient already has an active prescription sharing the generic ingredient{" "}
                <strong className="font-semibold">{evaluation.duplicateAlerts[0].genericRoot}</strong>:{" "}
                {evaluation.duplicateAlerts.map((d) => d.existingMedication).join(", ")}.
              </p>
            </div>
          </div>
        </div>
      )}

      {!hasAllergyAlert && !hasDuplicateAlert && typedMedication.trim().length >= 3 && (
        <p className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2.5 py-1.5 text-xs font-medium text-success">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>No allergy cross-reactivity or duplicate active therapy detected.</span>
        </p>
      )}
    </div>
  );
}
