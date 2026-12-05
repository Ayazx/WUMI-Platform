"use client";

import { useState, type ReactNode } from "react";

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
};

export function ReviewVisitSignature({ action, children }: Props) {
  const [hasUnsavedNote, setHasUnsavedNote] = useState(false);
  return (
    <form
      action={action}
      className="p-5"
      onSubmit={(event) => {
        const noteFields = document.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement
        >("#encounter-reason, #encounter-note, #encounter-assessment");
        const edited = Array.from(noteFields).find(
          (field) => field.value !== field.defaultValue,
        );
        if (edited) {
          event.preventDefault();
          setHasUnsavedNote(true);
          edited.focus();
        }
      }}
    >
      {hasUnsavedNote && (
        <p
          role="alert"
          className="mb-3 rounded-[var(--radius-sm)] bg-warn-surface p-3 text-sm text-warn"
        >
          Your visit note has unsaved changes. Save the visit note, then sign.
        </p>
      )}
      {children}
    </form>
  );
}
