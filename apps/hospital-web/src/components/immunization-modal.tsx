"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Save, ShieldCheck, X } from "lucide-react";
import {
  IMMUNIZATION_SITE_LABELS,
  type ImmunizationSite,
} from "@/components/immunizations-panel";

export type ImmunizationActionResult = {
  ok: boolean;
  error?: string;
};

/** WHO/EPI presets. Selecting one fills vaccine_code and vaccine_name; "custom" leaves them free. */
export const WHO_EPI_PRESETS = [
  { key: "hepb", label: "Hepatitis B", code: "CVX-08", name: "Hepatitis B" },
  { key: "bcg", label: "BCG", code: "CVX-19", name: "BCG" },
  { key: "mmr", label: "MMR", code: "CVX-03", name: "MMR" },
  { key: "tcv", label: "Typhoid TCV", code: "CVX-190", name: "Typhoid conjugate (TCV)" },
  { key: "flu", label: "Seasonal Influenza", code: "CVX-141", name: "Seasonal Influenza" },
  { key: "tdap", label: "Tdap", code: "CVX-115", name: "Tdap" },
  { key: "covid", label: "COVID-19", code: "CVX-208", name: "COVID-19" },
  { key: "custom", label: "Custom", code: "", name: "" },
] as const;

type PresetKey = (typeof WHO_EPI_PRESETS)[number]["key"];

const SITE_OPTIONS = Object.keys(IMMUNIZATION_SITE_LABELS) as ImmunizationSite[];

const CVX_PATTERN = /^CVX-\d{1,3}$/;

/** Clinic-local calendar date (YYYY-MM-DD) in Asia/Karachi. Only called on user action, never during render. */
const KARACHI_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function karachiToday(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return KARACHI_DATE.format(d);
}

type ImmunizationModalProps = {
  patientId: string;
  patientName: string;
  facilityId: string;
  recordImmunizationAction: (formData: FormData) => Promise<ImmunizationActionResult>;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

export function ImmunizationModal({
  patientId,
  patientName,
  facilityId,
  recordImmunizationAction,
}: ImmunizationModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const presetRef = useRef<HTMLSelectElement | null>(null);

  const [open, setOpen] = useState(false);
  const [presetKey, setPresetKey] = useState<PresetKey>("hepb");
  const [vaccineCode, setVaccineCode] = useState("CVX-08");
  const [vaccineName, setVaccineName] = useState("Hepatitis B");
  const [doseNumber, setDoseNumber] = useState("1");
  const [administeredOn, setAdministeredOn] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [site, setSite] = useState<"" | ImmunizationSite>("");
  const [nextDueDate, setNextDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resetForm = useCallback(() => {
    setPresetKey("hepb");
    setVaccineCode("CVX-08");
    setVaccineName("Hepatitis B");
    setDoseNumber("1");
    setAdministeredOn("");
    setLotNumber("");
    setSite("");
    setNextDueDate("");
    setNotes("");
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
    setErrorMessage(null);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      presetRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeModal]);

  function handlePresetChange(key: PresetKey) {
    setPresetKey(key);
    const preset = WHO_EPI_PRESETS.find((p) => p.key === key);
    if (preset && preset.code) {
      setVaccineCode(preset.code);
      setVaccineName(preset.name);
    }
  }

  function validate(): string | null {
    if (!CVX_PATTERN.test(vaccineCode.trim())) {
      return "Vaccine code must look like CVX-141.";
    }
    if (!vaccineName.trim()) return "Enter the vaccine name.";
    const dose = Number(doseNumber);
    if (!Number.isInteger(dose) || dose < 1 || dose > 10) {
      return "Dose number must be a whole number from 1 to 10.";
    }
    if (!administeredOn) return "Choose the date the dose was given.";
    if (administeredOn > karachiToday(1)) {
      return "The dose date cannot be later than tomorrow.";
    }
    if (nextDueDate && nextDueDate < administeredOn) {
      return "The next due date cannot be before the dose date.";
    }
    return null;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setErrorMessage(problem);
      return;
    }
    setErrorMessage(null);

    const fd = new FormData();
    fd.set("patientId", patientId);
    fd.set("facilityId", facilityId);
    fd.set("vaccineCode", vaccineCode.trim());
    fd.set("vaccineName", vaccineName.trim());
    fd.set("doseNumber", String(Number(doseNumber)));
    fd.set("administeredOn", administeredOn);
    if (lotNumber.trim()) fd.set("lotNumber", lotNumber.trim());
    if (site) fd.set("site", site);
    if (nextDueDate) fd.set("nextDueDate", nextDueDate);
    if (notes.trim()) fd.set("notes", notes.trim());

    startTransition(async () => {
      const result = await recordImmunizationAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to record this immunization. Try again.");
        return;
      }
      setOpen(false);
      resetForm();
      setErrorMessage(null);
      router.refresh();
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setAdministeredOn(karachiToday());
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-accent-ink/40 bg-accent-surface px-3.5 py-2 text-xs font-semibold text-accent-ink transition-colors duration-150 hover:bg-hover"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Record immunization</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-sunken/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="immunization-modal-title"
              className="wumi-popover-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="immunization-modal-title" className="text-sm font-semibold text-ink">
                      Record immunization
                    </h2>
                    <p className="text-xs text-ink-3">{patientName} · WHO/EPI registry entry</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close immunization dialog"
                  className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
                  >
                    {errorMessage}
                  </p>
                )}

                <div>
                  <label htmlFor="imm-preset" className={LABEL_CLASS}>
                    Vaccine preset
                  </label>
                  <select
                    ref={presetRef}
                    id="imm-preset"
                    name="preset"
                    value={presetKey}
                    onChange={(e) => handlePresetChange(e.target.value as PresetKey)}
                    className={INPUT_CLASS}
                  >
                    {WHO_EPI_PRESETS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                        {p.code ? ` (${p.code})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="imm-code" className={LABEL_CLASS}>
                      Vaccine code (CVX)
                    </label>
                    <input
                      id="imm-code"
                      name="vaccineCode"
                      type="text"
                      value={vaccineCode}
                      onChange={(e) => setVaccineCode(e.target.value.toUpperCase())}
                      placeholder="CVX-141"
                      autoComplete="off"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="imm-name" className={LABEL_CLASS}>
                      Vaccine name
                    </label>
                    <input
                      id="imm-name"
                      name="vaccineName"
                      type="text"
                      value={vaccineName}
                      onChange={(e) => setVaccineName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="imm-dose" className={LABEL_CLASS}>
                      Dose number
                    </label>
                    <input
                      id="imm-dose"
                      name="doseNumber"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={10}
                      value={doseNumber}
                      onChange={(e) => setDoseNumber(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="imm-administered" className={LABEL_CLASS}>
                      Administered on
                    </label>
                    <input
                      id="imm-administered"
                      name="administeredOn"
                      type="date"
                      value={administeredOn}
                      onChange={(e) => setAdministeredOn(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="imm-lot" className={LABEL_CLASS}>
                      Lot number (optional)
                    </label>
                    <input
                      id="imm-lot"
                      name="lotNumber"
                      type="text"
                      value={lotNumber}
                      onChange={(e) => setLotNumber(e.target.value)}
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="imm-site" className={LABEL_CLASS}>
                      Site (optional)
                    </label>
                    <select
                      id="imm-site"
                      name="site"
                      value={site}
                      onChange={(e) => setSite(e.target.value as "" | ImmunizationSite)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Not recorded</option>
                      {SITE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {IMMUNIZATION_SITE_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="imm-next-due" className={LABEL_CLASS}>
                    Next due date (optional)
                  </label>
                  <input
                    id="imm-next-due"
                    name="nextDueDate"
                    type="date"
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="imm-notes" className={LABEL_CLASS}>
                    Notes (optional)
                  </label>
                  <textarea
                    id="imm-notes"
                    name="notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Reactions observed, booster schedule, or handover notes…"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPending ? "Saving…" : "Save immunization"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

