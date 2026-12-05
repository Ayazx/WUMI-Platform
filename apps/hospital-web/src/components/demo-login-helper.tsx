"use client";

import { useState } from "react";
import { ChevronRight, Users } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";

import type { DemoAccount, DemoAccountGroup } from "@/lib/auth/demo-personas";

function setNativeInputValue(input: HTMLInputElement | null, value: string) {
  if (!input) return;
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  );
  if (descriptor?.set) {
    descriptor.set.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Compact collapsible demo-account quick-fill drawer for live walkthroughs.
 * Populates `#login-email` and `#login-password` in one click without altering form submission.
 */
export function DemoLoginHelper({ groups, password }: { groups: readonly DemoAccountGroup[]; password: string }) {
  const hydrated = useHydrated();
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);

  function fillCredentials(account: DemoAccount) {
    const emailEl = document.getElementById(
      "login-email",
    ) as HTMLInputElement | null;
    const passwordEl = document.getElementById(
      "login-password",
    ) as HTMLInputElement | null;

    setNativeInputValue(emailEl, account.email);
    setNativeInputValue(passwordEl, password);
    emailEl?.focus();
    setSelectedEmail(account.email);
  }

  return (
    <details className="group mt-5 rounded-[var(--radius-sm)] border border-line bg-sunken/60">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-ink-3 transition-colors duration-150 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
          <span>Demo accounts</span>
        </span>
        <ChevronRight
          className="h-3.5 w-3.5 text-ink-4 transition-transform duration-150 group-open:rotate-90"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-3 border-t border-line px-3 py-3">
        <p className="text-[11px] leading-relaxed text-ink-3">
          Select a persona to fill credentials. Demo staff 6-digit authenticator
          codes appear automatically on Step 2; Patient signs in directly.
        </p>

        {groups.map((group) => (
          <div key={group.label} className="space-y-1.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-4">
              {group.label}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {group.accounts.map((account) => {
                const active = selectedEmail === account.email;
                return (
                  <button
                    key={account.email}
                    type="button"
                    disabled={!hydrated}
                    onClick={() => fillCredentials(account)}
                    className={`rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-left text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? "border-accent-ink/50 bg-accent-surface text-accent-ink"
                        : "border-line-strong bg-raised text-ink-2 hover:bg-hover hover:text-ink"
                    }`}
                  >
                    {account.role}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
