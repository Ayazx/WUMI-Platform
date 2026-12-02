"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Save, UserPlus, X } from "lucide-react";

export type DependentActionResult = {
  ok: boolean;
  error?: string;
};

export const DEPENDENT_GENDERS = ["male", "female", "other", "unknown"] as const;
export const DEPENDENT_RELATIONSHIPS = [
  "child",
  "parent",
  "spouse",
  "sibling",
  "guardian",
  "caregiver",
] as const;

export type DependentGender = (typeof DEPENDENT_GENDERS)[number];
export type DependentRelationship = (typeof DEPENDENT_RELATIONSHIPS)[number];

export const DEPENDENT_GENDER_LABELS: Record<DependentGender, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
  unknown: "Prefer not to say",
};

export const DEPENDENT_RELATIONSHIP_LABELS: Record<DependentRelationship, string> = {
  child: "Child",
  parent: "Parent",
  spouse: "Spouse",
  sibling: "Sibling",
  guardian: "Guardian",
  caregiver: "Caregiver",
};

const MIN_BIRTH_DATE = "1900-01-01";
const NAME_MAX = 80;

/** Clinic-local calendar date (YYYY-MM-DD) in Asia/Karachi. Only called from user actions, never during render. */
const KARACHI_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function karachiToday(): string {
  return KARACHI_DATE.format(new Date());
}

type DependentModalProps = {
  createDependentAction: (formData: FormData) => Promise<DependentActionResult>;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

export function DependentModal({ createDependentAction }: DependentModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const givenRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [gender, setGender] = useState<DependentGender>("female");
  const [birthDate, setBirthDate] = useState("");
  const [relationship, setRelationship] = useState<DependentRelationship>("child");
  const [maxDate, setMaxDate] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resetForm = useCallback(() => {
    setGivenName("");
    setFamilyName("");
    setGender("female");
    setBirthDate("");
    setRelationship("child");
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
      givenRef.current?.focus();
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

  function validate(): string | null {
    const given = givenName.trim();
    const family = familyName.trim();
    if (!given || !family) return "Enter both the given name and the family name.";
    if (given.length > NAME_MAX || family.length > NAME_MAX) {
      return `Names must be ${NAME_MAX} characters or fewer.`;
    }
    if (!birthDate) return "Choose the dependent's birth date.";
    if (birthDate < MIN_BIRTH_DATE) return "Birth date cannot be before 1900.";
    if (maxDate && birthDate > maxDate) return "Birth date cannot be in the future.";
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
    fd.set("givenName", givenName.trim());
    fd.set("familyName", familyName.trim());
    fd.set("gender", gender);
    fd.set("birthDate", birthDate);
    fd.set("relationship", relationship);

    startTransition(async () => {
      const result = await createDependentAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to add this dependent. Check the details and try again.");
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
          setMaxDate(karachiToday());
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover"
      >
        <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Add family dependent</span>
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
              aria-labelledby="dependent-modal-title"
              className="wumi-popover-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="dependent-modal-title" className="text-sm font-semibold text-ink">
                      Add family dependent
                    </h2>
                    <p className="text-xs text-ink-3">Creates a chart you manage on their behalf</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close dependent dialog"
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

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="dependent-given-name" className={LABEL_CLASS}>
                      Given name
                    </label>
                    <input
                      ref={givenRef}
                      id="dependent-given-name"
                      name="givenName"
                      type="text"
                      autoComplete="off"
                      maxLength={NAME_MAX}
                      value={givenName}
                      onChange={(e) => setGivenName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="dependent-family-name" className={LABEL_CLASS}>
                      Family name
                    </label>
                    <input
                      id="dependent-family-name"
                      name="familyName"
                      type="text"
                      autoComplete="off"
                      maxLength={NAME_MAX}
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="dependent-gender" className={LABEL_CLASS}>
                      Gender
                    </label>
                    <select
                      id="dependent-gender"
                      name="gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value as DependentGender)}
                      className={INPUT_CLASS}
                    >
                      {DEPENDENT_GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {DEPENDENT_GENDER_LABELS[g]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="dependent-birth-date" className={LABEL_CLASS}>
                      Birth date
                    </label>
                    <input
                      id="dependent-birth-date"
                      name="birthDate"
                      type="date"
                      min={MIN_BIRTH_DATE}
                      max={maxDate || undefined}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="dependent-relationship" className={LABEL_CLASS}>
                    Relationship to you
                  </label>
                  <select
                    id="dependent-relationship"
                    name="relationship"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value as DependentRelationship)}
                    className={INPUT_CLASS}
                  >
                    {DEPENDENT_RELATIONSHIPS.map((r) => (
                      <option key={r} value={r}>
                        {DEPENDENT_RELATIONSHIP_LABELS[r]}
                      </option>
                    ))}
                  </select>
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
                    <span>{isPending ? "Saving…" : "Save dependent"}</span>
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

