"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

type CopyButtonProps = {
  value: string;
  label?: string;
  className?: string;
};

/**
 * Compact clipboard copy button that flashes a Check icon + "Copied" state for 1.8s.
 */
export function CopyButton({
  value,
  label = "Copy to clipboard",
  className = "",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? undefined : label}
      title={copied ? "Copied" : label}
      className={`print:hidden inline-flex min-h-[32px] items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-1 font-mono text-[10px] font-medium transition-colors duration-150 ${
        copied
          ? "border-success/40 bg-success-surface text-success"
          : "border-line bg-sunken text-ink-3 hover:border-line-strong hover:bg-hover hover:text-ink"
      } ${className}`.trim()}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Copied</span>
        </>
      ) : (
        <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
