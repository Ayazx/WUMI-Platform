"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  LayoutDashboard,
  UserCheck,
  Users,
  Calendar,
  ClipboardList,
  Receipt,
  Landmark,
  FlaskConical,
  Pill,
  GitMerge,
  ShieldAlert,
  Laptop,
  CloudUpload,
} from "lucide-react";
import type { NavLink, NavLinkKey } from "@/lib/dashboard-nav";

const ICONS: Record<NavLinkKey, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  analytics: BarChart3,
  reception: UserCheck,
  queue: Users,
  schedule: Calendar,
  worklist: ClipboardList,
  patients: Users,
  visits: ClipboardList,
  billing: Receipt,
  rails: Landmark,
  lab: FlaskConical,
  pharmacy: Pill,
  merge: GitMerge,
  operations: ShieldAlert,
  sessions: Laptop,
  outbox: CloudUpload,
};

export function NavLinks({ links }: { links: readonly NavLink[] }) {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap items-center gap-1 lg:flex-1 lg:flex-col lg:items-stretch lg:gap-0.5 lg:overflow-y-auto">
      {links.map((link) => {
        const Icon = ICONS[link.key] ?? LayoutDashboard;
        const active =
          link.href === "/"
            ? pathname === "/"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.key}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.99] ${
              active
                ? "bg-accent-surface text-ink shadow-[var(--lift-sm)]"
                : "text-ink-2 hover:bg-hover hover:text-ink"
            }`}
          >
            <span
              aria-hidden="true"
              className={`hidden h-4 w-0.5 rounded-full transition-opacity duration-150 lg:block ${
                active ? "bg-accent-ink opacity-100" : "bg-transparent opacity-0"
              }`}
            />
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                active ? "text-accent-ink" : "text-ink-3 group-hover:text-ink"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{link.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
