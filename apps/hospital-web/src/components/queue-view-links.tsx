import Link from "next/link";

type View = { href: string; label: string; selected: boolean; count?: number };

export function QueueViewLinks({ label, views }: { label: string; views: View[] }) {
  return (
    <nav aria-label={label} className="my-4 flex flex-wrap gap-2 print:hidden">
      {views.map((view) => (
        <Link key={view.href} href={view.href} aria-current={view.selected ? "page" : undefined}
          className={`inline-flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-sm font-medium ${view.selected ? "border-accent-ink bg-accent-surface text-ink" : "border-line-strong bg-raised text-ink-2 hover:bg-hover"}`}>
          {view.label}
          {view.count != null && <span className="font-mono text-xs tabular-nums">{view.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
