"use client";

import { useState, type ChangeEvent, type ClipboardEvent } from "react";

type MfaCodeInputProps = {
  id?: string;
  name?: string;
  value?: string;
  onValueChange?: (next: string) => void;
};

function sanitizeDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

/**
 * Auto-focused numeric 6-digit TOTP input that strips non-digits on input/paste
 * and displays a live 0/6 → 6/6 progress badge. Supports both controlled and
 * uncontrolled usage.
 */
export function MfaCodeInput({
  id = "mfa-code",
  name = "code",
  value,
  onValueChange,
}: MfaCodeInputProps) {
  const [internalCode, setInternalCode] = useState("");
  const isControlled = value !== undefined;
  const code = isControlled ? sanitizeDigits(value) : internalCode;
  const complete = code.length === 6;

  function updateCode(raw: string) {
    const next = sanitizeDigits(raw);
    if (!isControlled) {
      setInternalCode(next);
    }
    onValueChange?.(next);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    updateCode(event.target.value);
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    if (!pasted) return;
    event.preventDefault();
    updateCode(pasted);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-xs font-medium text-ink-2"
        >
          6-digit authenticator code
        </label>
        <span
          aria-live="polite"
          className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150 ${
            complete
              ? "border-success/40 bg-success-surface text-success"
              : "border-line bg-sunken text-ink-3"
          }`}
        >
          {code.length}/6
        </span>
      </div>
      <input
        id={id}
        name={name}
        value={code}
        onChange={handleChange}
        onPaste={handlePaste}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        autoFocus
        placeholder="000000"
        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-4 py-3.5 text-center font-mono text-2xl font-medium tracking-[0.45em] tabular-nums text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
      />
    </div>
  );
}
