"use client";

import { useId, useRef, type ReactNode } from "react";

export function IdentityDialog({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const label = useId();
  return <>
    <button className="min-h-11 w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-4 py-2 text-sm font-semibold text-ink"
      type="button" onClick={() => dialog.current?.showModal()}>Reconcile patient identity</button>
    <dialog ref={dialog} aria-labelledby={label}
      className="m-auto max-h-[85vh] w-[min(34rem,calc(100%-2rem))] overflow-y-auto rounded-[var(--radius-md)] border border-line-strong bg-raised p-5 text-ink backdrop:bg-ink/50">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <h3 id={label} className="font-semibold">Reconcile patient identity</h3>
        <button type="button" className="min-h-8 underline" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {children}
    </dialog>
  </>;
}
