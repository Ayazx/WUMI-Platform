"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { applyTheme, THEMES, type Theme } from "./theme-toggle";
import { ModalSurface } from "./ui/modal-surface";

export type CommandRoute = {
  href: string;
  label: string;
  section?: string;
  keywords?: string;
};

const waveTenRoutes = {
  beds: { href: "/operations/inpatient", label: "Inpatient bed operations", section: "Hospital", keywords: "wards admission transfer discharge beds" },
  triage: { href: "/operations/inpatient/ed", label: "Emergency triage", section: "Hospital", keywords: "ED ESI acuity escalation" },
  mar: { href: "/operations/inpatient/mar", label: "MAR and discharge", section: "Hospital", keywords: "medications inpatient dose reconciliation" },
  handover: { href: "/operations/inpatient/handover", label: "Nursing handover", section: "Hospital", keywords: "SBAR shift acknowledgement" },
  quality: { href: "/operations/quality", label: "Quality & patient experience", section: "Operations", keywords: "measures incidents feedback cohorts" },
  communications: { href: "/operations/communications", label: "Communications & follow-up", section: "Operations", keywords: "WhatsApp voice missed calls handoff tasks" },
  inventory: { href: "/pharmacy/inventory", label: "Stock, lots and recalls", section: "Pharmacy", keywords: "inventory expiry quarantine" },
  reconciliation: { href: "/pharmacy/reconciliation", label: "Pharmacy shift reconciliation", section: "Pharmacy", keywords: "prescription owners outstanding holds exceptions" },
  catalog: { href: "/lab/catalog", label: "Analyzer and interval policy", section: "Laboratory", keywords: "catalog reference ranges analytes" },
  amendments: { href: "/lab/amendments", label: "Specimens, amendments and billing", section: "Laboratory", keywords: "accession recollect report lineage charges" },
} satisfies Record<string, CommandRoute>;

export type WaveTenDestination = keyof typeof waveTenRoutes;

export function WaveTenLinks({ destinations, manifest = false }: {
  destinations: readonly WaveTenDestination[]; manifest?: boolean;
}) {
  if (!destinations.length && !manifest) return null;
  return <nav aria-label="Workstation shortcuts" className="flex flex-wrap gap-2"
    data-wave-ten-manifest={manifest ? "authorized" : undefined}>
    {destinations.map(key => <Link key={key} href={waveTenRoutes[key].href} prefetch={false}
      data-wave-ten-destination={manifest ? key : undefined}
      className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-medium text-ink hover:bg-hover">
      {waveTenRoutes[key].label}
    </Link>)}
  </nav>;
}

async function readWaveTenRoutes(signal: AbortSignal): Promise<CommandRoute[]> {
  // The shell owns HttpOnly session and facility cookies. The Operations page renders
  // a capability-only link manifest without running its usual operational queues.
  const response = await fetch("/operations?view=workstation-shortcuts", {
    cache: "no-store", credentials: "same-origin", redirect: "error", signal,
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html")) return [];
  const template = document.createElement("template");
  template.innerHTML = await response.text();
  const links = template.content.querySelectorAll<HTMLAnchorElement>(
    'nav[data-wave-ten-manifest="authorized"] a[data-wave-ten-destination]',
  );
  const authorized = new Set([...links].map(link => link.dataset.waveTenDestination));
  return Object.entries(waveTenRoutes).filter(([key]) => authorized.has(key)).map(([, route]) => route);
}

type Command = { id: string; label: string; section: string; searchText: string } & (
  | { kind: "route"; href: string }
  | { kind: "theme"; theme: Theme }
);

const subscribePlatform = () => () => {};
const platformShortcut = () => /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl+K";
const defaultShortcut = () => "Ctrl+K";

export function CommandPalette({ routes }: { routes: readonly CommandRoute[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [shortcuts, setShortcuts] = useState<{ pathname: string; routes: CommandRoute[] } | null>(null);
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
    for (const route of [...routes, ...(shortcuts?.pathname === pathname ? shortcuts.routes : [])]) {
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
        id: `theme-${option.id}`, kind: "theme", theme: option.id,
        label: `Use ${option.label} theme`, section: "Appearance",
        searchText: `theme ${option.label} ${option.keywords} appearance`.toLowerCase(),
      });
    }
    return result;
  }, [pathname, routes, shortcuts]);
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = entries.filter((entry) => words.every((word) => entry.searchText.includes(word)));
  const index = Math.min(activeIndex, matches.length - 1);
  const activeId = index >= 0 ? `${listId}-${index}` : undefined;
  useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId]);

  const close = useCallback(() => {
    setOpen(false); setQuery(""); setActiveIndex(0); setShortcuts(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const request = new AbortController();
    readWaveTenRoutes(request.signal).then(routes => {
      if (!request.signal.aborted) setShortcuts({ pathname, routes });
    }).catch(() => {
      if (!request.signal.aborted) setShortcuts({ pathname, routes: [] });
    });
    return () => request.abort();
  }, [open, pathname]);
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
          placeholder="Find a page or action" value={query} autoComplete="off"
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
              {entry.label}
            </span>
            <span className="text-xs text-ink-2">{entry.section}</span>
          </li>,
        )}
      </ul>
      {matches.length === 0 && <p role="status" className="px-5 pb-5 text-sm text-ink-2">{shortcuts?.pathname === pathname ? "No matches. Try another search." : "Checking workstation shortcuts…"}</p>}
    </ModalSurface>}
  </>;
}
