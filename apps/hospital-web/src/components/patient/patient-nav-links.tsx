"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Calendar,
  ClipboardList,
  Eye,
  FileHeart,
  FlaskConical,
  KeyRound,
  Menu,
  MessageSquare,
  MessageSquareHeart,
  Pill,
  QrCode,
  Receipt,
  ShieldCheck,
  Smile,
  Stethoscope,
  TestTube,
  User,
  Users,
  X,
} from "lucide-react";

export type PatientNavKey =
  | "insights"
  | "card"
  | "records"
  | "reports"
  | "health-history"
  | "medications"
  | "find-care"
  | "appointments"
  | "lab-tests"
  | "dental"
  | "messages"
  | "family"
  | "feedback"
  | "consents"
  | "access-history"
  | "billing"
  | "profile"
  | "security";

export type PatientNavGroup = {
  heading: string;
  items: readonly {
    key: PatientNavKey;
    href: string;
    label: string;
  }[];
};

export const PATIENT_NAV_GROUPS: readonly PatientNavGroup[] = [
  {
    heading: "My health",
    items: [
      { key: "insights", href: "/patient", label: "Health overview" },
      { key: "health-history", href: "/patient/health-history", label: "Health history" },
      { key: "card", href: "/patient/card", label: "Health card" },
      { key: "records", href: "/patient/records", label: "My records" },
      { key: "reports", href: "/patient/reports", label: "Lab reports" },
      { key: "medications", href: "/patient/medications", label: "Medicines" },
      { key: "find-care", href: "/patient/find-care", label: "Find care" },
    ],
  },
  {
    heading: "Care and bills",
    items: [
      { key: "appointments", href: "/patient/appointments", label: "Appointments" },
      { key: "lab-tests", href: "/patient/lab-tests", label: "Lab tests" },
      { key: "dental", href: "/patient/dental", label: "Dental treatment" },
      { key: "messages", href: "/patient/messages", label: "Care team messages" },
      { key: "family", href: "/patient/family", label: "Family and caregivers" },
      { key: "feedback", href: "/patient/feedback", label: "Feedback and support" },
      { key: "billing", href: "/patient/billing", label: "Bills and receipts" },
    ],
  },
  {
    heading: "Privacy and account",
    items: [
      { key: "consents", href: "/patient/consents", label: "Record sharing" },
      {
        key: "access-history",
        href: "/patient/access-history",
        label: "Who viewed my record",
      },
      { key: "profile", href: "/patient/profile", label: "My profile" },
      { key: "security", href: "/patient/security", label: "Security and devices" },
    ],
  },
];

const ICONS: Record<PatientNavKey, React.ComponentType<{ className?: string }>> = {
  insights: Activity,
  card: QrCode,
  records: FileHeart,
  reports: FlaskConical,
  "health-history": ClipboardList,
  medications: Pill,
  "find-care": Stethoscope,
  appointments: Calendar,
  "lab-tests": TestTube,
  dental: Smile,
  messages: MessageSquare,
  family: Users,
  feedback: MessageSquareHeart,
  consents: ShieldCheck,
  "access-history": Eye,
  billing: Receipt,
  profile: User,
  security: KeyRound,
};

export function PatientNavLinks({
  pendingConsentCount = 0,
}: {
  pendingConsentCount?: number;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);

  const isActive = (href: string) =>
    href === "/patient"
      ? pathname === "/patient"
      : pathname === href || pathname.startsWith(`${href}/`);

  const activeItem =
    PATIENT_NAV_GROUPS.flatMap((g) => g.items).find((item) => isActive(item.href)) ??
    PATIENT_NAV_GROUPS[0].items[0];

  const renderLinks = (onNavigate?: () => void) => (
    <div className="space-y-4">
      {PATIENT_NAV_GROUPS.map((group) => (
        <div key={group.heading}>
          <p className="mb-1.5 px-2.5 text-xs font-medium text-ink-3">
            {group.heading}
          </p>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.key];
              const active = isActive(item.href);
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.99] ${
                    active
                      ? "bg-accent-surface text-ink shadow-[var(--lift-sm)]"
                      : "text-ink-2 hover:bg-hover hover:text-ink"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-4 w-0.5 rounded-full transition-opacity duration-150 ${
                      active ? "bg-accent-ink opacity-100" : "bg-transparent opacity-0"
                    }`}
                  />
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                      active ? "text-accent-ink" : "text-ink-3 group-hover:text-ink"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.key === "consents" && pendingConsentCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-warn/40 bg-warn-surface px-1.5 font-mono text-[10px] font-semibold tabular-nums text-warn">
                      {pendingConsentCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Mobile compact toggle */}
      <div className="lg:hidden" onKeyDown={(event) => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          menuTrigger.current?.focus();
        }
      }}>
        <button
          ref={menuTrigger}
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls={mobileOpen ? "patient-mobile-nav" : undefined}
          className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-medium text-ink shadow-[var(--lift-sm)] hover:bg-hover"
        >
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            {(() => {
              const ActiveIcon = ICONS[activeItem.key];
              return <ActiveIcon className="h-4 w-4 text-accent-ink" aria-hidden="true" />;
            })()}
            <span>Menu</span><span className="truncate text-ink-2">· {activeItem.label}</span>
            {pendingConsentCount > 0 && (
              <span className="rounded-full border border-warn/40 bg-warn-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-warn">
                {pendingConsentCount} access {pendingConsentCount === 1 ? "request" : "requests"}
              </span>
            )}
          </span>
          {mobileOpen ? (
            <X className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          ) : (
            <Menu className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          )}
        </button>
        {mobileOpen && (
          <div
            id="patient-mobile-nav"
            className="wumi-popover-in mt-3 rounded-[var(--radius-md)] border border-line bg-raised p-3 shadow-[var(--lift-md)]"
          >
            {renderLinks(() => setMobileOpen(false))}
          </div>
        )}
      </div>

      {/* Desktop full sidebar list */}
      <div className="wumi-nav-scroll hidden lg:block lg:flex-1 lg:overflow-y-auto">
        {renderLinks()}
      </div>
    </>
  );
}
