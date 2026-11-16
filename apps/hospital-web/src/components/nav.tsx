import Link from "next/link";

const links = [
  { href: "/", label: "Overview" },
  { href: "/reception", label: "Reception" },
  { href: "/queue", label: "Queue" },
  { href: "/schedule", label: "Schedule" },
  { href: "/worklist", label: "Worklist" },
  { href: "/billing", label: "Billing" },
  { href: "/rails", label: "Rails" },
  { href: "/lab", label: "Lab" },
  { href: "/pharmacy", label: "Pharmacy" },
  { href: "/merge", label: "Merge" },
  { href: "/operations", label: "Operations" },
];

export function Nav() {
  return (
    <nav
      aria-label="Main"
      className="mb-8 flex flex-wrap items-center gap-1 border-b border-line pb-3"
    >
      <span className="mr-4 text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
        Wumi
      </span>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="rounded-[var(--radius-sm)] px-3 py-1.5 text-sm text-ink-2 hover:bg-raised hover:text-ink"
        >
          {l.label}
        </Link>
      ))}
      <form action="/auth/signout" method="post" className="ml-auto">
        <button
          type="submit"
          className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-raised"
        >
          Sign out
        </button>
      </form>
    </nav>
  );
}
