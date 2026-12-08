"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { WORKSTATION_GROUPS, type WorkstationDestination } from "@/lib/dashboard-nav";
import { usePathname } from "next/navigation";
import {
  Menu,
  BadgeCheck,
  Building2,
  UserPlus,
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


const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  verify: BadgeCheck,
  staff: Users,
  platform: Building2,
  onboarding: UserPlus,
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

export function NavLinks({ links: destinations }: { links: readonly WorkstationDestination[] }) {
  const pathname = usePathname();

  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const matches = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  // Only the most specific destination is current (/platform must not light up on /platform/feature-flags);
  // My profile lives in the footer, so /staff/profile is not "Staff & invitations".
  const current = pathname.startsWith("/staff/profile") ? undefined
    : destinations.filter((item) => matches(item.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const isActive = (href: string) => current?.href === href;
  const analytics = destinations.find((item) => item.href === "/dashboard");

  return (
    <div className="wumi-nav-scroll min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <button ref={trigger} type="button" aria-controls={menuId} aria-expanded={open} onClick={() => setOpen(!open)}
          className="inline-flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink">
          <Menu aria-hidden="true" className="h-4 w-4 shrink-0" /> Menu
          {current && <span className="truncate text-ink-2">· {current.label}</span>}
        </button>
        {analytics && <Link href={analytics.href} aria-current={isActive(analytics.href) ? "page" : undefined}
          className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-sm font-medium text-accent-ink hover:bg-hover">
          <BarChart3 className="h-4 w-4" aria-hidden="true" /> Analytics
        </Link>}
      </div>
      <div id={menuId} className={`${open ? "block" : "hidden"} space-y-4 py-2 lg:block lg:py-0`}>
        {WORKSTATION_GROUPS.map((section) => {
          const items = destinations.filter((item) => item.section === section);
          if (!items.length) return null;
          return <div key={section}>
            {section !== "Workspace" && <p className="mb-1 px-2.5 text-xs font-medium text-ink-3">{section}</p>}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const Icon = ICONS[item.key] ?? LayoutDashboard;
                const active = isActive(item.href);
                return <li key={item.href} className={item.key === "analytics" ? "hidden lg:block" : undefined}>
                  <Link href={item.href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                    className={`flex min-h-9 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm ${active ? "bg-accent-surface font-semibold text-ink" : "font-medium text-ink-2 hover:bg-hover hover:text-ink"}`}>
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-accent-ink" : "text-ink-3"}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>;
              })}
            </ul>
          </div>;
        })}
      </div>
    </div>
  );
}
