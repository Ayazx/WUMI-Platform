"use client";

import {
  useCallback,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { ModalSurface } from "./ui/modal-surface";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";

export type BreakGlassActionResult = { ok: boolean; error?: string };

export type ConsentBreakGlassModalProps = {
  patientId: string;
  facilityName: string;
  access: Record<string, unknown>;
  isLocked?: boolean;
  requestAction: (formData: FormData) => Promise<void>;
  breakGlassAction: (formData: FormData) => Promise<BreakGlassActionResult>;
};

type ActiveTab = "consent" | "breakglass";

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

function resolveAccessBasis(
  access: Record<string, unknown>,
  isLocked: boolean,
): string {
  if (isLocked) return "No active access";
  if (access.consent_whole) return "Whole-record consent";
  if (access.open_widened) return "Open sharing";
  if (
    access.consent_encounters ||
    access.consent_labs ||
    access.consent_prescriptions
  ) {
    return "Permission for specific records";
  }
  return "Active treatment";
}

function ScopeCell({
  label,
  value,
  granted,
}: {
  label: string;
  value: string;
  granted?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 px-3 py-2">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
        {label}
      </p>
      <p
        className={`mt-0.5 text-xs font-semibold ${
          granted === true
            ? "text-success"
            : granted === false
              ? "text-ink-3"
              : "text-ink"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function ConsentBreakGlassModal({
  patientId,
  facilityName,
  access,
  isLocked = false,
  requestAction,
  breakGlassAction,
}: ConsentBreakGlassModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const permissionTabRef = useRef<HTMLButtonElement>(null);
  const emergencyTabRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ActiveTab>("consent");
  const [granteeType, setGranteeType] = useState<"facility" | "practitioner">(
    "facility",
  );
  const [scope, setScope] = useState<"whole" | "category">("whole");
  const [category, setCategory] = useState<
    "encounters" | "labs" | "prescriptions"
  >("encounters");
  const [reasonCode, setReasonCode] = useState<
    | "emergency_treatment"
    | "patient_incapacitated"
    | "imminent_harm"
    | "care_continuity"
    | "other"
  >("emergency_treatment");
  const [reason, setReason] = useState("");
  const [breakGlassError, setBreakGlassError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const closeModal = useCallback(() => {
    setOpen(false);
    setBreakGlassError(null);
    setReason("");
    setReasonCode("emergency_treatment");
  }, []);

  const handleBreakGlassSubmit = useCallback(
    (formData: FormData) => {
      setBreakGlassError(null);
      startTransition(async () => {
        const result = await breakGlassAction(formData).catch(() => ({ ok: false, error: "Emergency access could not be confirmed. Please check the record and try again." }));
        if (!result.ok) {
          setBreakGlassError(
            result.error ??
              "Emergency access could not be granted. Please verify your justification and password.",
          );
          return;
        }
        closeModal();
        router.refresh();
      });
    },
    [breakGlassAction, closeModal, router],
  );

  const postureLabel = String(
    access.posture ?? (isLocked ? "restricted" : "—"),
  );
  const encountersGranted = Boolean(access.consent_encounters);
  const labsGranted = Boolean(access.consent_labs);
  const rxGranted = Boolean(access.consent_prescriptions);
  const accessBasis = resolveAccessBasis(access, isLocked);
  const trimmedReasonLen = reason.trim().length;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setTab("consent");
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={
          isLocked
            ? "inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover"
            : "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:border-accent-ink/50 hover:bg-hover hover:text-ink"
        }
      >
        <ShieldCheck
          className={`h-3.5 w-3.5 shrink-0 ${isLocked ? "" : "text-accent-ink"}`}
          aria-hidden="true"
        />
        {isLocked ? "Request patient permission" : "Record access"}
      </button>

      {open && (
        <ModalSurface label="Patient record access" triggerRef={triggerRef} initialFocusRef={permissionTabRef} onClose={() => { if (!isPending) closeModal(); }} className="max-w-xl">
            {/* Modal header */}
            <div className="flex items-center justify-between gap-3 border-b border-line bg-band/60 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-accent-ink"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-ink">
                  Patient record access
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isPending}
                aria-label="Close record access"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 transition-colors duration-150 hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* 2-tab switcher */}
              <div
                role="tablist"
                aria-label="How to access this record"
                onKeyDown={(event) => {
                  if (isPending || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === "Home" ? "consent" : event.key === "End" ? "breakglass" : tab === "consent" ? "breakglass" : "consent";
                  setTab(next);
                  (next === "consent" ? permissionTabRef : emergencyTabRef).current?.focus();
                }}
                className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-line bg-sunken p-1"
              >
                <button
                  id="tab-request-consent"
                  ref={permissionTabRef}
                  tabIndex={tab === "consent" ? 0 : -1}
                  type="button"
                  role="tab"
                  disabled={isPending}
                  aria-selected={tab === "consent"}
                  aria-controls={tab === "consent" ? "panel-request-consent" : undefined}
                  onClick={() => setTab("consent")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                    tab === "consent"
                      ? "bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                      : "text-ink-2 hover:bg-hover hover:text-ink"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Request permission
                </button>
                <button
                  id="tab-break-glass"
                  ref={emergencyTabRef}
                  tabIndex={tab === "breakglass" ? 0 : -1}
                  type="button"
                  role="tab"
                  disabled={isPending}
                  aria-selected={tab === "breakglass"}
                  aria-controls={tab === "breakglass" ? "panel-break-glass" : undefined}
                  onClick={() => setTab("breakglass")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                    tab === "breakglass"
                      ? "border-danger/50 bg-danger-surface text-danger shadow-[var(--lift-sm)]"
                      : "border-transparent text-ink-2 hover:bg-hover hover:text-ink"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Emergency access
                </button>
              </div>

              {/* Tab Panel 1: Request Consent */}
              {tab === "consent" && (
                <form
                  id="panel-request-consent"
                  role="tabpanel"
                  aria-labelledby="tab-request-consent"
                  action={requestAction}
                  className="space-y-4"
                >
                  <input type="hidden" name="patientId" value={patientId} />

                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold text-ink-2">
                      Who needs access?
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border p-3 transition-colors duration-150 ${
                          granteeType === "facility"
                            ? "border-accent-ink/55 bg-accent-surface/50"
                            : "border-line bg-sunken/60 hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="granteeType"
                          value="facility"
                          checked={granteeType === "facility"}
                          onChange={() => setGranteeType("facility")}
                          className="mt-0.5 accent-accent"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-ink">
                            Facility
                          </span>
                          <span className="block truncate text-[11px] text-ink-3">
                            {facilityName}
                          </span>
                        </span>
                      </label>

                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border p-3 transition-colors duration-150 ${
                          granteeType === "practitioner"
                            ? "border-accent-ink/55 bg-accent-surface/50"
                            : "border-line bg-sunken/60 hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="granteeType"
                          value="practitioner"
                          checked={granteeType === "practitioner"}
                          onChange={() => setGranteeType("practitioner")}
                          className="mt-0.5 accent-accent"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-ink">
                            Current practitioner
                          </span>
                          <span className="block text-[11px] text-ink-3">
                            Your signed-in account
                          </span>
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold text-ink-2">
                      Which records do you need?
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border p-3 transition-colors duration-150 ${
                          scope === "whole"
                            ? "border-accent-ink/55 bg-accent-surface/50"
                            : "border-line bg-sunken/60 hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="scope"
                          value="whole"
                          checked={scope === "whole"}
                          onChange={() => setScope("whole")}
                          className="mt-0.5 accent-accent"
                        />
                        <span>
                          <span className="block text-xs font-semibold text-ink">
                            Whole record
                          </span>
                          <span className="block text-[11px] text-ink-3">
                            Encounters, labs, and prescriptions
                          </span>
                        </span>
                      </label>

                      <label
                        className={`flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border p-3 transition-colors duration-150 ${
                          scope === "category"
                            ? "border-accent-ink/55 bg-accent-surface/50"
                            : "border-line bg-sunken/60 hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="scope"
                          value="category"
                          checked={scope === "category"}
                          onChange={() => setScope("category")}
                          className="mt-0.5 accent-accent"
                        />
                        <span>
                          <span className="block text-xs font-semibold text-ink">
                            One record category
                          </span>
                          <span className="block text-[11px] text-ink-3">
                            Visits, lab results, or prescriptions
                          </span>
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  {scope === "category" ? (
                    <div>
                      <label
                        htmlFor="consent-category"
                        className="mb-1 block text-xs font-semibold text-ink-2"
                      >
                        Record category
                      </label>
                      <select
                        id="consent-category"
                        name="category"
                        value={category}
                        onChange={(event) =>
                          setCategory(
                            event.target.value as
                              | "encounters"
                              | "labs"
                              | "prescriptions",
                          )
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="encounters">Encounters</option>
                        <option value="labs">Labs</option>
                        <option value="prescriptions">Prescriptions</option>
                      </select>
                    </div>
                  ) : (
                    <input type="hidden" name="category" value="" />
                  )}

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isPending}
                      className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink"
                    >
                      Cancel
                    </button>
                    <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                      Send permission request
                    </SubmitButton>
                  </div>
                </form>
              )}

              {/* Tab Panel 2: Emergency Break-Glass */}
              {tab === "breakglass" && (
                <form
                  id="panel-break-glass"
                  role="tabpanel"
                  aria-labelledby="tab-break-glass"
                  // onSubmit, not action: a form action resets the controlled category select on a refused try (Matrix D136).
                  onSubmit={(event) => {
                    event.preventDefault();
                    handleBreakGlassSubmit(new FormData(event.currentTarget));
                  }}
                  aria-busy={isPending}
                  className="space-y-4"
                >
                  <input type="hidden" name="patientId" value={patientId} />

                  {breakGlassError && (
                    <p
                      role="alert"
                      className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
                    >
                      {breakGlassError}
                    </p>
                  )}

                  <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-danger/40 bg-danger-surface p-3.5 text-danger">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="space-y-1 text-xs leading-relaxed">
                      <p className="font-semibold">
                        Emergency access lasts one hour
                      </p>
                      <p>
                        Opening this record without prior patient permission creates a permanent audit entry.
                        The patient and security reviewers receive an immediate notification.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="break-glass-category"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Emergency category
                    </label>
                    <select
                      id="break-glass-category"
                      name="reasonCode"
                      value={reasonCode}
                      onChange={(event) =>
                        setReasonCode(
                          event.target.value as
                            | "emergency_treatment"
                            | "patient_incapacitated"
                            | "imminent_harm"
                            | "care_continuity"
                            | "other",
                        )
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="emergency_treatment">
                        Emergency treatment
                      </option>
                      <option value="patient_incapacitated">
                        Patient incapacitated
                      </option>
                      <option value="imminent_harm">Imminent harm</option>
                      <option value="care_continuity">Care continuity</option>
                      <option value="other">Other emergency</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor="break-glass-reason"
                        className="text-xs font-semibold text-ink-2"
                      >
                        Emergency clinical justification
                      </label>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          trimmedReasonLen >= 10
                            ? "text-success"
                            : "text-ink-3"
                        }`}
                      >
                        {trimmedReasonLen} / 10 min chars
                      </span>
                    </div>
                    <textarea
                      id="break-glass-reason"
                      name="reason"
                      rows={3}
                      minLength={10}
                      required
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Explain why care cannot wait for permission."
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="break-glass-password"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Password to confirm emergency access
                    </label>
                    <PasswordInput
                      id="break-glass-password"
                      name="stepupPassword"
                      required
                      autoComplete="current-password"
                      placeholder="Your workstation password"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isPending}
                      className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPending || trimmedReasonLen < 10}
                      className="rounded-[var(--radius-sm)] border border-danger/55 bg-danger-surface px-4 py-2 text-sm font-semibold text-danger transition-colors duration-150 hover:border-danger disabled:opacity-60"
                    >
                      {isPending
                        ? "Confirming…"
                        : "Confirm one-hour emergency access"}
                    </button>
                  </div>
                </form>
              )}
              {/* Active Consent Posture & Scopes Grid */}
              <details className="rounded-[var(--radius-sm)] border border-line p-3">
                <summary className="cursor-pointer text-sm font-medium text-ink">Current permissions</summary>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <ScopeCell label="Sharing setting" value={postureLabel} />
                  <ScopeCell
                    label="Encounters"
                    value={encountersGranted ? "Granted" : "Not granted"}
                    granted={encountersGranted}
                  />
                  <ScopeCell
                    label="Labs"
                    value={labsGranted ? "Granted" : "Not granted"}
                    granted={labsGranted}
                  />
                  <ScopeCell
                    label="Prescriptions"
                    value={rxGranted ? "Granted" : "Not granted"}
                    granted={rxGranted}
                  />
                  <div className="col-span-2 sm:col-span-2">
                    <ScopeCell label="Access basis" value={accessBasis} />
                  </div>
                </div>
              </details>
            </div>
        </ModalSurface>
      )}
    </>
  );
}
