import Link from "next/link";
import { AlertTriangle, Eye, ShieldCheck } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatTimestamp,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type AccessReceipt = {
  ts: string;
  actor_name: string | null;
  actor_role: string | null;
  facility_name: string | null;
  event_type: string | null;
  table_name: string | null;
  is_break_glass: boolean;
  is_self?: boolean;
};

type AccessFilter = "all" | "views" | "changes" | "emergency";

const FILTERS: readonly { key: AccessFilter; label: string; href: string }[] = [
  { key: "all", label: "All events", href: "/patient/access-history" },
  {
    key: "views",
    label: "Record views",
    href: "/patient/access-history?type=views",
  },
  {
    key: "changes",
    label: "Updates & consents",
    href: "/patient/access-history?type=changes",
  },
  {
    key: "emergency",
    label: "Emergency break-glass",
    href: "/patient/access-history?type=emergency",
  },
];

// Plain words for what was opened (Matrix D139); unknown tables fall back to their spaced name.
const RECORD_LABELS: Record<string, string> = {
  patients: "your profile",
  encounters: "visits",
  break_glass_grants: "emergency access",
  consents: "record sharing",
  observations: "vitals and results",
  medication_requests: "prescriptions",
  service_requests: "test orders",
  diagnostic_reports: "lab reports",
  attachments: "documents",
};

function recordLabel(table: string): string {
  return RECORD_LABELS[table] ?? table.replaceAll("_", " ");
}

function isSystemActor(row: AccessReceipt): boolean {
  return !row.actor_name && (row.actor_role ?? "").includes("worker");
}

function formatRole(role: string | null | undefined): string {
  if (!role) return "Clinician";
  return role
    .split("_")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
    .join(" ");
}

function accessBasis(row: AccessReceipt): {
  label: string;
  tone: "danger" | "accent" | "neutral";
} {
  if (row.is_break_glass) {
    return { label: "Emergency Break-Glass", tone: "danger" };
  }
  if (row.table_name === "consents") {
    return { label: "Consent", tone: "accent" };
  }
  return { label: "Recorded access", tone: "neutral" };
}

export default async function PatientAccessHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const activeFilter: AccessFilter =
    sp.type === "views" || sp.type === "changes" || sp.type === "emergency"
      ? sp.type
      : "all";

  const pageNumber = Number(sp.page ?? 1);
  const page =
    Number.isSafeInteger(pageNumber) && pageNumber > 0 && pageNumber <= 1000000
      ? pageNumber
      : 1;
  const pageHref = (n: number) =>
    `/patient/access-history?type=${activeFilter}&page=${n}`;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let entries: AccessReceipt[] = [];
  let loadError: string | null = null;

  if (patient) {
    const res = await supabase.rpc("api_get_my_access_history", {
      p_limit: 100,
      p_offset: (page - 1) * 100,
      p_type: activeFilter === "all" ? null : activeFilter,
    });
    if (res.error) {
      loadError = res.error.message;
    } else if (Array.isArray(res.data)) {
      entries = res.data as AccessReceipt[];
    }
  }

  const breakGlassEntries = entries.filter((e) => e.is_break_glass);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Who viewed my record"
        subtitle="See who used your record, when they used it, and where the access took place."
        actions={
          <Link
            href="/patient/consents"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink shadow-[var(--lift-sm)] hover:bg-hover"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
            <span>Manage consents</span>
          </Link>
        }
      />

      {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}

      {breakGlassEntries.length > 0 && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-danger/50 bg-danger-surface p-5 shadow-[var(--lift-sm)]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-danger"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-danger">
                Emergency Break-Glass access recorded (
                {breakGlassEntries.length}{" "}
                {breakGlassEntries.length === 1 ? "event" : "events"})
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-2">
                A clinician invoked emergency override access without prior
                standing consent. Review the highlighted entries below and
                verify you received urgent care at the named facility.
              </p>
            </div>
          </div>
        </div>
      )}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<Eye className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to inspect your access audit history."
            actionHref="/patient/profile"
            actionLabel="Link my clinic record"
          />
        </SectionCard>
      ) : loadError ? null : (
        <MotionEnter>
          <SectionCard
            title="Access receipts"
            titleId="access-receipts-heading"
            description={
              loadError
                ? undefined
                : `${entries.length} audited ${
                    entries.length === 1 ? "event" : "events"
                  } on this page.`
            }
            action={
              <div
                role="navigation"
                aria-label="Filter access history"
                className="flex flex-wrap items-center gap-1.5"
              >
                {FILTERS.map((f) => {
                  const active = activeFilter === f.key;
                  return (
                    <Link
                      key={f.key}
                      href={f.href}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-transparent bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                          : "border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-hover hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </Link>
                  );
                })}
              </div>
            }
            noPadding
          >
            {entries.length === 0 ? (
              <EmptyState
                icon={<Eye className="h-5 w-5" aria-hidden="true" />}
                title="No access events in this view"
                description={
                  activeFilter === "emergency"
                    ? "No emergency break-glass overrides have been recorded on your chart."
                    : "Whenever a clinician or facility views or updates your record, an immutable receipt appears here."
                }
              />
            ) : (
              <ol className="divide-y divide-line">
                {entries.map((row, index) => (
                  <li
                    key={row.ts + index}
                    className={
                      row.is_break_glass
                        ? "bg-danger-surface px-5 py-4"
                        : "px-5 py-4"
                    }
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-ink">
                        {row.is_self ? "You" : row.actor_name || (isSystemActor(row) ? "Wumi system" : "Name unavailable")}
                      </h3>
                      <time dateTime={row.ts} className="text-xs text-ink-3">
                        {formatTimestamp(row.ts)}
                      </time>
                    </div>
                    <p className="mt-1 text-sm text-ink-2">
                      {row.is_self
                        ? "Your own account"
                        : isSystemActor(row)
                        ? "Automated task, no person involved"
                        : `${row.facility_name || "Facility unavailable"} · ${formatRole(row.actor_role)}`}
                    </p>
                    <p className="mt-1 text-sm text-ink-2">
                      {row.event_type?.replaceAll("_", " ") || "Record access"}
                      {row.table_name
                        ? " · " + recordLabel(row.table_name)
                        : ""}
                    </p>
                    <p
                      className={
                        row.is_break_glass
                          ? "mt-1 text-xs font-semibold text-danger"
                          : "mt-1 text-xs text-ink-3"
                      }
                    >
                      {accessBasis(row).label}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {(page > 1 || entries.length === 100) && (
              <nav
                aria-label="Access history pages"
                className="flex justify-between gap-4 p-4 text-sm font-semibold text-accent-ink"
              >
                {page > 1 && (
                  <Link href={pageHref(page - 1)}>Newer events</Link>
                )}
                {entries.length === 100 && (
                  <Link href={pageHref(page + 1)}>Older events</Link>
                )}
              </nav>
            )}
          </SectionCard>
        </MotionEnter>
      )}
    </div>
  );
}
