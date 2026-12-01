"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Keyboard, X } from "lucide-react";

type ShortcutRow = {
  keys: readonly string[];
  separator?: string;
  description: string;
};

const SHORTCUTS: readonly ShortcutRow[] = [
  {
    keys: ["⌘K", "Ctrl+K"],
    separator: "/",
    description: "Open Quick Jump command palette",
  },
  {
    keys: ["?"],
    description: "Toggle keyboard shortcuts",
  },
  {
    keys: ["↑", "↓"],
    separator: "/",
    description: "Move selection in command palette",
  },
  {
    keys: ["↵"],
    description: "Open selected desk or switch theme",
  },
  {
    keys: ["Esc"],
    description: "Close open dialogs & popovers",
  },
];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (
        event.key === "?" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised text-ink-2 shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-hover hover:text-ink"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-sunken/75 px-4 pt-[12vh] backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            className="w-full max-w-md overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
          >
            <div className="flex items-center justify-between gap-2.5 border-b border-line bg-band/60 px-4 py-3">
              <div className="flex items-center gap-2">
                <Keyboard
                  className="h-4 w-4 shrink-0 text-accent-ink"
                  aria-hidden="true"
                />
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2">
                  Keyboard shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close keyboard shortcuts"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 transition-colors hover:bg-hover hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <ul className="divide-y divide-line px-4 py-1.5">
              {SHORTCUTS.map((item) => (
                <li
                  key={item.description}
                  className="flex items-center justify-between gap-4 py-2.5"
                >
                  <span className="text-xs text-ink-2">{item.description}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((keyLabel, index) => (
                      <span key={keyLabel} className="inline-flex items-center gap-1">
                        {index > 0 && item.separator && (
                          <span
                            aria-hidden="true"
                            className="font-mono text-[10px] text-ink-4"
                          >
                            {item.separator}
                          </span>
                        )}
                        <kbd className="rounded-[var(--radius-sm)] border border-line bg-sunken px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                          {keyLabel}
                        </kbd>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-2 border-t border-line bg-sunken/70 px-4 py-2 font-mono text-[10px] text-ink-4">
              <span>Press ? anytime to toggle</span>
              <span>ESC close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
