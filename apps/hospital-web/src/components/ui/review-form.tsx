"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { ModalSurface } from "./modal-surface";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";

type Props = {
  action: (data: FormData) => Promise<void>;
  title: string;
  description: string;
  confirmLabel: string;
  fields: ReadonlyArray<readonly [string, string]>;
  password?: boolean;
  children: ReactNode;
  className?: string;
};

type Review = { entries: [string, string][]; summary: [string, string][] };

/** Two-step review for text-only administrative forms. Only explicitly named fields are displayed. */
export function ReviewForm({
  action,
  title,
  description,
  confirmLabel,
  fields,
  password,
  children,
  className,
}: Props) {
  const hydrated = useHydrated();
  const trigger = useRef<HTMLElement | null>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [sending, setSending] = useState(false);
  const passwordId = useId();

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    trigger.current = (event.nativeEvent as SubmitEvent).submitter ?? form.querySelector("button");
    const values = new FormData(form);
    const entries = Array.from(values.entries()).filter(
      (pair): pair is [string, string] => typeof pair[1] === "string",
    );
    const summary = fields.flatMap(([name, label]): [string, string][] => {
      const value = values.get(name);
      if (typeof value !== "string" || !value.trim()) return [];
      const control = form.elements.namedItem(name);
      return [
        [label, control instanceof HTMLSelectElement ? control.selectedOptions[0].text : value],
      ];
    });
    setReview({ entries, summary });
  }

  function close() {
    if (!sending) setReview(null);
  }

  return (
    <>
      <form method="post" onSubmit={preview}>
        <fieldset disabled={!hydrated || sending} className={className}>
          {children}
        </fieldset>
      </form>
      {review && (
        <ModalSurface
          label={title}
          triggerRef={trigger}
          initialFocusRef={edit}
          onClose={close}
          className="max-w-lg"
        >
          <div className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-sm text-ink-2">{description}</p>
            <dl className="divide-y divide-line">
              {review.summary.map(([label, value]) => (
                <div key={label} className="py-2">
                  <dt className="text-xs text-ink-3">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <form
              className="space-y-4"
              action={async (data) => {
                setSending(true);
                try {
                  await action(data);
                } finally {
                  setSending(false);
                  setReview(null);
                }
              }}
            >
              {review.entries.map(([name, value], index) => (
                <input key={index} type="hidden" name={name} value={value} />
              ))}
              {password && (
                <div>
                  <label className="mb-1 block text-sm font-medium" htmlFor={passwordId}>
                    Confirm with your account password
                  </label>
                  <PasswordInput
                    id={passwordId}
                    name="stepupPassword"
                    required
                    autoComplete="current-password"
                    className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-ink"
                  />
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  ref={edit}
                  type="button"
                  disabled={sending}
                  onClick={close}
                  className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm"
                >
                  Back to details
                </button>
                <SubmitButton
                  disabled={sending}
                  className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg"
                >
                  {sending ? "Saving…" : confirmLabel}
                </SubmitButton>
              </div>
            </form>
          </div>
        </ModalSurface>
      )}
    </>
  );
}
