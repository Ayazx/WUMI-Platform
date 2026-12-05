"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { applyTheme, THEMES, type Theme } from "./theme-toggle";
import { ModalSurface } from "./ui/modal-surface";

export type CommandRoute = {
  href: string;
  label: string;
  section?: string;
  keywords?: string;
};

type Command = { id: string; label: string; section: string; searchText: string } & (
  | { kind: "route"; href: string }
  | { kind: "theme"; theme: Theme; swatch: string }
);

const subscribePlatform = () => () => {};
const platformShortcut = () => /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl+K";
const defaultShortcut = () => "Ctrl+K";

export function CommandPalette({ routes }: { routes: readonly CommandRoute[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const shortcut = useSyncExternalStore(subscribePlatform, platformShortcut, defaultShortcut);
  const entries = useMemo(() => {
    const result: Command[] = [];
    const seen = new Set<string>();
    for (const route of routes) {
      if (!route.href || seen.has(route.href)) continue;
      seen.add(route.href);
      result.push({
        id: route.href, kind: "route", href: route.href, label: route.label,
        section: route.section ?? "Pages",
        searchText: [route.label, route.href, route.section, route.keywords].join(" ").toLowerCase(),
      });
    }
    for (const option of THEMES) {
      result.push({
        id: `theme-${option.id}`, kind: "theme", theme: option.id, swatch: option.swatchClass,
        label: `Use ${option.label} theme`, section: "Appearance",
        searchText: `theme ${option.label} ${option.subtitle} ${option.keywords} appearance`.toLowerCase(),
      });
    }
    return result;
  }, [routes]);
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = entries.filter((entry) => words.every((word) => entry.searchText.includes(word)));
  const index = Math.min(activeIndex, matches.length - 1);
  const activeId = index >= 0 ? `${listId}-${index}` : undefined;
  useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId]);

  const close = useCallback(() => { setOpen(false); setQuery(""); setActiveIndex(0); }, []);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (!open && document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      event.preventDefault();
      if (open) close();
      else setOpen(true);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, close]);

  function choose(entry: Command) {
    close();
    if (entry.kind === "theme") applyTheme(entry.theme);
    else router.push(entry.href);
  }

  return <>
    <button ref={trigger} type="button" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 text-sm font-medium text-ink hover:bg-hover">
      <Search className="h-4 w-4" aria-hidden="true" /> Search
      <kbd aria-hidden="true" className="hidden font-mono text-xs text-ink-3 sm:inline">{shortcut}</kbd>
    </button>
    {open && <ModalSurface label="Find a page or action" triggerRef={trigger} initialFocusRef={input} onClose={close} className="max-w-lg">
      <div className="flex items-center gap-2 border-b border-line p-3">
        <Search className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
        <input ref={input} type="text" role="combobox" aria-label="Search pages and actions" aria-autocomplete="list"
          aria-expanded="true" aria-controls={listId} aria-activedescendant={activeId}
          className="min-w-0 flex-1 rounded-[var(--radius-sm)] bg-raised px-2 py-2 text-sm text-ink placeholder:text-ink-3"
          placeholder="Find a page or action" value={query}
          onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches.length) return;
            if (event.key === "Enter") { event.preventDefault(); choose(matches[index]); }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActiveIndex((index + step + matches.length) % matches.length);
            }
          }}
        />
        <button type="button" aria-label="Close search" onClick={close} className="rounded-[var(--radius-sm)] p-2 text-ink-2 hover:bg-hover">
          <X className="h-4 w-4" aria-hidden="true"/>
        </button>
      </div>
      <ul id={listId} role="listbox" aria-label="Matching pages and actions" className="max-h-[min(55dvh,24rem)] overflow-y-auto p-2">
        {matches.map((entry, position) =>
          <li key={entry.id} id={`${listId}-${position}`} role="option" aria-selected={position === index}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(entry)}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm text-ink hover:bg-hover ${position === index ? "bg-accent-surface font-semibold" : ""}`}>
            <span className="flex min-w-0 items-center gap-2">
              {entry.kind === "theme" && <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full border border-line-strong ${entry.swatch}`} />}
              {entry.label}
            </span>
            <span className="text-xs text-ink-2">{entry.section}</span>
          </li>,
        )}
      </ul>
      {matches.length === 0 && <p role="status" className="px-5 pb-5 text-sm text-ink-2">No matches. Try another search.</p>}
    </ModalSurface>}
  </>;
}
