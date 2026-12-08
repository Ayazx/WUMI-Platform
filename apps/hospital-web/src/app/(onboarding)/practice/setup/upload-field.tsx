"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { MAX_UPLOAD_BYTES, uploadProblem } from "@/lib/practitioner-onboarding";

const MESSAGES: Record<string, string> = {
  file_too_large: "Files must be 10 MB or smaller.",
  unsupported_mime: "Upload a PDF, JPEG, PNG or WebP file.",
  not_pending_practitioner: "This account cannot upload practitioner documents.",
  not_authorized: "You are not allowed to upload this document.",
  aal2_required: "Confirm your sign-in with your authenticator code first.",
  practitioner_not_verified: "Photos can be added once you are verified.",
  rate_limited: "Too many uploads in a short time. Wait a few minutes and try again.",
};

/**
 * Uploads one file as soon as it is chosen and keeps the returned id in a hidden input,
 * so the surrounding server-action form only ever sends ids, never file bytes.
 */
export function UploadField({
  kind,
  name,
  label,
  hint,
  required = false,
  accept = "application/pdf,image/jpeg,image/png,image/webp",
  resultKey = "document_id",
  initialId,
}: {
  kind: string;
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  accept?: string;
  resultKey?: "document_id" | "path";
  /** A document already on the application; it is sent again unless a new file replaces it. */
  initialId?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(initialId ?? "");
  const [state, setState] = useState<"idle" | "uploading" | "done" | "error" | "kept">(initialId ? "kept" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  // A save pressed mid-upload would send the form without this file and still report success.
  useEffect(() => {
    const form = fileRef.current?.form;
    if (!form) return;
    const hold = (event: Event) => {
      if (!busy.current) return;
      event.preventDefault();
      event.stopPropagation();
      setHeld(true);
    };
    form.addEventListener("submit", hold, true);
    return () => form.removeEventListener("submit", hold, true);
  }, []);

  async function upload(file: File | undefined) {
    setValue("");
    setMessage(null);
    if (!file) return setState("idle");
    const problem = resultKey === "document_id" ? uploadProblem(kind, file.type, file.size) : file.size > MAX_UPLOAD_BYTES / 2 ? "file_too_large" : null;
    if (problem) {
      setState("error");
      return setMessage(MESSAGES[problem] ?? "That file cannot be used.");
    }
    setState("uploading");
    setHeld(false);
    busy.current = true;
    const body = new FormData();
    body.set("kind", kind);
    body.set("requestId", crypto.randomUUID());
    body.set("file", file);
    try {
      const response = await fetch("/practice/setup/upload", { method: "POST", body });
      const json = (await response.json()) as Record<string, string>;
      if (!response.ok || !json[resultKey]) {
        setState("error");
        return setMessage(MESSAGES[json.error] ?? "The upload did not finish. Try again.");
      }
      setValue(json[resultKey]);
      setState("done");
    } catch {
      setState("error");
      setMessage("The upload did not finish. Check your connection and try again.");
    } finally {
      busy.current = false;
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-2">
        {label}
        {required && <span className="text-ink-3"> (required)</span>}
      </label>
      <input
        id={id}
        ref={fileRef}
        type="file"
        accept={accept}
        aria-describedby={`${id}-status`}
        onChange={(event) => upload(event.currentTarget.files?.[0])}
        className="block w-full text-sm text-ink-2 file:me-3 file:rounded-[var(--radius-sm)] file:border file:border-line-strong file:bg-raised file:px-3 file:py-1.5 file:text-sm file:text-ink-2"
      />
      <input type="hidden" name={name} value={value} required={required} />
      <p id={`${id}-status`} role="status" aria-live="polite" className="mt-1 text-xs text-ink-3">
        {state === "uploading" && (
          <span className="inline-flex items-center gap-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Uploading…
            {held && " Not saved yet: press save again once this says Uploaded."}
          </span>
        )}
        {state === "done" && (
          <span className="inline-flex items-center gap-1 text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Uploaded
          </span>
        )}
        {state === "error" && <span className="text-danger">{message}</span>}
        {state === "kept" && "Sent with your earlier application. Choose a file only to replace it."}
        {state === "idle" && hint}
      </p>
    </div>
  );
}
