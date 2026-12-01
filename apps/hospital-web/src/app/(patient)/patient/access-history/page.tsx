import Link from "next/link";
import { AlertTriangle, Building2, Eye, ShieldCheck, User } from "lucide-react";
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
};

type AccessFilter = "all" | "views" | "changes" | "emergency";

const FILTERS: readonly { key: AccessFilter; label: string; href: string }[] = [
  { key: "all", label: "All events", href: "/patient/access-history" },
  { key: "views", label: "Record views", href: "/patient/access-history?type=views" },
  { key: "changes", label: "Updates & consents", href: "/patient/access-history?type=changes" },
  {
    key: "emergency",
    label: "Emergency break-glass",
    href: "/patient/access-history?type=emergency",
  },
];

function formatRole(role: string | null | undefined): string {
  if (!role) return "Authorized actor";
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
  return { label: "Treatment / Consent", tone: "neutral" };
}

export default async function PatientAccessHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const sp = await searchParams;
  const activeFilter: AccessFilter =
    sp.type === "views" || sp.type === "changes" || sp.type === "emergency"
      ? sp.type
      : "all";

  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let entries: AccessReceipt[] = [];
  let loadError: string | null = null;

  if (patient) {
    const res = await supabase.rpc("api_get_my_access_history", {
      p_limit: 100,
      p_offset: 0,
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
        kicker="Immutable Audit Trail"
        title="Who Viewed My Record"
        subtitle="Every read, clinical update, consent change, and emergency break-glass override on your chart is logged immutably and cannot be deleted by any staff member."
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
                Emergency Break-Glass access recorded ({breakGlassEntries.length}{" "}
                {breakGlassEntries.length === 1 ? "event" : "events"})
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-2">
                A clinician invoked emergency override access without prior standing
                consent. Review the highlighted entries below and verify you received
                urgent care at the named facility.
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
            actionLabel="Go to Profile & Claim"
          />
        </SectionCard>
      ) : (
        <MotionEnter>
          <SectionCard
            title="Access receipts"
            titleId="access-receipts-heading"
            description={`${entries.length} audited ${
              entries.length === 1 ? "event" : "events"
            } matching filter.`}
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
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">
                    Immutable record access audit history
                  </caption>
                  <thead>
                    <tr className="border-b border-line bg-band/30 font-mono text-[11px] uppercase tracking-wider text-ink-3">
                      <th scope="col" className="px-5 py-3 font-medium">
                        Actor &amp; Role
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Facility
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Action
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Access Basis
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Timestamp
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {entries.map((row, idx) => {
                      const basis = accessBasis(row);
                      return (
                        <tr
                          key={`${row.ts}-${idx}`}
                          className={
                            row.is_break_glass
                              ? "bg-danger-surface/40"
                              : "transition-colors hover:bg-hover/50"
                          }
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-start gap-2">
                              <User
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  row.is_break_glass ? "text-danger" : "text-ink-3"
                                }`}
                                aria-hidden="true"
                              />
                              <div>
                                <p className="font-medium text-ink">
                                  {row.actor_name || "Authenticated Staff"}
                                </p>
                                <p className="text-xs text-ink-3">
                                  {formatRole(row.actor_role)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-ink-2">
                            <span className="inline-flex items-center gap-1.5">
                              <Building2
                                className="h-3.5 w-3.5 text-ink-4"
                                aria-hidden="true"
                              />
                              <span>{row.facility_name || "—"}</span>
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs capitalize text-ink-2">
                            <span>{row.event_type || "viewed"}</span>
                            {row.table_name && (
                              <span className="ml-1.5 font-mono text-[11px] text-ink-4">
                                ({row.table_name.replace(/_/g, " ")})
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                                basis.tone === "danger"
                                  ? "border-danger/45 bg-danger-surface text-danger"
                                  : basis.tone === "accent"
                                    ? "border-accent-ink/35 bg-accent-surface text-accent-ink"
                                    : "border-line-strong bg-sunken text-ink-2"
                              }`}
                            >
                              {row.is_break_glass && (
                                <AlertTriangle
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{basis.label}</span>
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3">
                            {formatTimestamp(row.ts)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </MotionEnter>
      )}
    </div>
  );
}
