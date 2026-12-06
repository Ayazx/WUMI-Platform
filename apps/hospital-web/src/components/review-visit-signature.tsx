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
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >("#consultation-editor [data-consultation-initial]");
        const edited = Array.from(noteFields).find(
          (field) => field.value !== field.dataset.consultationInitial,
        );
        if (edited) {
          event.preventDefault();
          setHasUnsavedNote(true);
          const section = edited.closest("details");
          if (section) section.open = true;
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
