"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

export type Theme = "dark" | "light" | "sky" | "navy";

export type ThemeOption = {
  id: Theme;
  label: string;
  shortLabel: string;
  subtitle: string;
  swatchClass: string;
  keywords: string;
};

export const THEMES: readonly ThemeOption[] = [
  {
    id: "dark",
    label: "Lagoon Ink",
    shortLabel: "Lagoon Ink",
    subtitle: "Dark clinical",
    swatchClass: "theme-swatch-dark",
    keywords: "dark lagoon ink default night",
  },
  {
    id: "light",
    label: "Clinic Paper",
    shortLabel: "Clinic Paper",
    subtitle: "Warm paper",
    swatchClass: "theme-swatch-light",
    keywords: "light clinic paper daylight warm",
  },
  {
    id: "sky",
    label: "Sky Clinical",
    shortLabel: "Sky Clinical",
    subtitle: "Light teal",
    swatchClass: "theme-swatch-sky",
    keywords: "sky clinical light teal crisp",
  },
  {
    id: "navy",
    label: "Teal · Navy · Gold",
    shortLabel: "Teal · Navy",
    subtitle: "Institutional dark",
    swatchClass: "theme-swatch-navy",
    keywords: "navy teal gold institutional dark hospital",
  },
] as const;

const STORAGE_KEY = "wumi-theme";
const THEME_EVENT = "wumi-theme-change";

function parseTheme(value: string | null | undefined): Theme {
  if (value === "light" || value === "sky" || value === "navy" || value === "dark") {
    return value;
  }
  return "dark";
}

function getSnapshot(): Theme {
  if (typeof document === "undefined") return "dark";
  return parseTheme(document.documentElement.dataset.theme);
}

function getServerSnapshot(): Theme {
  return "dark";
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      const next = parseTheme(event.newValue);
      document.documentElement.dataset.theme = next;
      callback();
    }
  };
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function applyTheme(next: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const current = THEMES.find((option) => option.id === theme) ?? THEMES[0];

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleSelect = (next: Theme) => {
    applyTheme(next);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative lg:w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="inline-flex items-center justify-between gap-2 rounded-full border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink-2 shadow-[var(--lift-sm)] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out-expo)] hover:bg-hover hover:text-ink active:scale-[0.98] lg:w-full"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 rounded-full border border-line-strong ${current.swatchClass}`}
          />
          <span className="sr-only">Theme: </span>
          <span className="truncate">{current.shortLabel}</span>
        </span>
        <ChevronsUpDown
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-ink-3"
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Workstation themes"
          className="absolute bottom-full right-0 z-50 mb-2 w-56 overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-raised p-1.5 shadow-[var(--lift-md)] lg:left-0 lg:right-auto lg:w-full lg:min-w-[13.5rem]"
        >
          <p className="px-2.5 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">
            Workstation theme
          </p>
          <div className="space-y-0.5">
            {THEMES.map((option) => {
              const isActive = option.id === theme;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => handleSelect(option.id)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition-colors ${
                    isActive
                      ? "bg-accent-surface text-ink"
                      : "text-ink-2 hover:bg-hover hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 rounded-full border border-line-strong ${option.swatchClass}`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-ink">
                        {option.label}
                      </span>
                      <span className="block truncate text-[11px] text-ink-3">
                        {option.subtitle}
                      </span>
                    </span>
                  </span>
                  {isActive && (
                    <Check
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-accent-ink"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
