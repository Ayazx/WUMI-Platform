"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Contrast, Search, X } from "lucide-react";

export type CommandRoute = {
  href: string;
  label: string;
  section?: string;
  keywords?: string;
};

type CommandEntry =
  | {
      id: string;
      kind: "route";
      label: string;
      subtitle: string;
      section: string;
      href: string;
      searchText: string;
    }
  | {
      id: string;
      kind: "theme";
      label: string;
      subtitle: string;
      section: string;
      searchText: string;
    };

const STORAGE_KEY = "wumi-theme";
const THEME_EVENT = "wumi-theme-change";

function toggleThemePreference() {
  if (typeof document === "undefined") return;
  const current =
    document.documentElement.dataset.theme === "light" ? "light" : "dark";
  const next = current === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function CommandPalette({
  routes,
}: {
  routes: readonly CommandRoute[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo<CommandEntry[]>(() => {
    const seen = new Set<string>();
    const routeEntries: CommandEntry[] = [];

    for (const route of routes) {
      if (!route.href || seen.has(route.href)) continue;
      seen.add(route.href);
      routeEntries.push({
        id: `route:${route.href}`,
        kind: "route",
        label: route.label,
        subtitle: route.href,
        section: route.section ?? "Navigate",
        href: route.href,
        searchText: `${route.label} ${route.href} ${route.section ?? ""} ${route.keywords ?? ""}`.toLowerCase(),
      });
    }

    routeEntries.push({
      id: "action:toggle-theme",
      kind: "theme",
      label: "Switch theme: Lagoon Ink / Clinic Paper",
      subtitle: "Toggle dark and light workstation palette",
      section: "Quick actions",
      searchText: "switch theme lagoon ink clinic paper dark light appearance mode",
    });

    return routeEntries;
  }, [routes]);

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return entries;
    return entries.filter((entry) => entry.searchText.includes(trimmed));
  }, [entries, query]);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);

  const executeEntry = useCallback(
    (entry: CommandEntry) => {
      if (entry.kind === "route") {
        closePalette();
        router.push(entry.href);
      } else {
        toggleThemePreference();
        closePalette();
      }
    },
    [closePalette, router],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => {
          if (prev) {
            setQuery("");
            setActiveIndex(0);
            return false;
          }
          return true;
        });
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        closePalette();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closePalette]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const clampedIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[clampedIndex];
      if (target) {
        executeEntry(target);
      }
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 max-w-full items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 text-xs text-ink-3 shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-hover hover:text-ink"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
        <span className="truncate">Quick jump</span>
        <kbd
          aria-hidden="true"
          className="rounded-[var(--radius-sm)] border border-line bg-raised px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-2"
        >
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-sunken/75 px-4 pt-[12vh] backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePalette();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
          >
            <div className="flex items-center gap-2.5 border-b border-line bg-band/60 px-4 py-3">
              <Search
                className="h-4 w-4 shrink-0 text-accent-ink"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Jump to a desk, dashboard, or action…"
                aria-label="Filter routes and actions"
                className="w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-4 focus:outline-none"
              />
              <button
                type="button"
                onClick={closePalette}
                aria-label="Close command palette"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 transition-colors hover:bg-hover hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-ink-3">
                  No matching routes or actions for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul role="listbox" aria-label="Matching commands" className="space-y-1">
                  {filtered.map((entry, index) => {
                    const isSelected = index === clampedIndex;
                    return (
                      <li key={entry.id} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => executeEntry(entry)}
                          className={`flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "bg-accent-surface text-ink"
                              : "text-ink-2 hover:bg-hover hover:text-ink"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {entry.kind === "theme" ? (
                              <Contrast
                                className="h-4 w-4 shrink-0 text-tide"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowRight
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSelected ? "text-accent-ink" : "text-ink-4"
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">
                                {entry.label}
                              </p>
                              <p className="truncate font-mono text-[11px] text-ink-3">
                                {entry.subtitle}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">
                            {entry.section}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-line bg-sunken/70 px-4 py-2 font-mono text-[10px] text-ink-4">
              <span>↑↓ navigate · ↵ select</span>
              <span>ESC close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
