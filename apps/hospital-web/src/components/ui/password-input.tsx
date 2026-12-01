"use client";

import {
  useState,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { Eye, EyeOff } from "lucide-react";

export type PasswordInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type"
> & {
  wrapperClassName?: string;
};

/**
 * Password input with a right-aligned visibility toggle and live Caps Lock indicator.
 * Forwards all standard input props so labels, placeholders, and form bindings stay intact.
 */
export function PasswordInput({
  className = "",
  wrapperClassName,
  onKeyDown,
  onKeyUp,
  onMouseDown,
  onBlur,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const isFullWidth = /\bw-full\b/.test(className);

  function syncCapsLock(
    event: KeyboardEvent<HTMLInputElement> | MouseEvent<HTMLInputElement>,
  ) {
    if (typeof event.getModifierState === "function") {
      setCapsLock(event.getModifierState("CapsLock"));
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    syncCapsLock(event);
    onKeyDown?.(event);
  }

  function handleKeyUp(event: KeyboardEvent<HTMLInputElement>) {
    syncCapsLock(event);
    onKeyUp?.(event);
  }

  function handleMouseDown(event: MouseEvent<HTMLInputElement>) {
    syncCapsLock(event);
    onMouseDown?.(event);
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    setCapsLock(false);
    onBlur?.(event);
  }

  return (
    <span
      className={
        wrapperClassName ??
        (isFullWidth ? "block w-full" : "inline-block align-middle")
      }
    >
      <span className={isFullWidth ? "relative block w-full" : "relative inline-block"}>
        <input
          {...props}
          type={visible ? "text" : "password"}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onMouseDown={handleMouseDown}
          onBlur={handleBlur}
          className={`${className} pe-9`.trim()}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "Hide characters" : "Reveal characters"}
          aria-pressed={visible}
          className="absolute inset-y-0 end-0 inline-flex items-center justify-center px-2.5 text-ink-3 transition-colors duration-150 hover:text-ink focus-visible:rounded-[var(--radius-sm)]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </span>
      {capsLock && (
        <span
          role="status"
          aria-live="polite"
          className="mt-1.5 inline-flex items-center rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn"
        >
          Caps Lock
        </span>
      )}
    </span>
  );
}
