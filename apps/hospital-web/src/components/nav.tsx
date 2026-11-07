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
];

export function Nav() {
  return (
    <nav className="mb-8 flex items-center gap-1 border-b border-slate-800 pb-3">
      <span className="mr-4 text-xs font-medium uppercase tracking-[0.2em] text-teal-400">
        Wumi
      </span>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="rounded-md px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          {l.label}
        </Link>
      ))}
      <form action="/auth/signout" method="post" className="ml-auto">
        <button className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800">
          Sign out
        </button>
      </form>
    </nav>
  );
}
