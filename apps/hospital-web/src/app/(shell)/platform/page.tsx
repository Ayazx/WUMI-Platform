import { formatTimestamp } from "@/lib/clinic-time";
import tableStyles from "@/components/ui/desk-table.module.css";
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MapPin,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { readFacilities } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { reviewOrganizationApplication } from "./actions";

export const instant = false;

type VerificationDoc = {
  label?: string;
  name?: string;
  path?: string;
};

type PlatformApplicationRow = {
  id?: string;
  organization_id?: string;
  organization_name?: string;
  org_name?: string;
  legal_name?: string;
  name?: string;
  legal_registration_no?: string | null;
  facility_name?: string | null;
  primary_facility_name?: string | null;
  facility_type?: string | null;
  type?: string | null;
  city?: string | null;
  verification_docs?: VerificationDoc[] | unknown;
  verification_status?: string | null;
  status?: string | null;
  rejection_reason?: string | null;
  created_at?: string | null;
};

const stamp = (value: string | null | undefined) =>
  formatTimestamp(value);

function parseApplications(data: unknown): PlatformApplicationRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is PlatformApplicationRow => item !== null && typeof item === "object",
  );
}

function formatDocs(docs: unknown): string {
  if (!Array.isArray(docs) || docs.length === 0) return "None attached";
  const labels = docs
    .map((doc) => {
      if (typeof doc === "string") return doc;
      if (doc && typeof doc === "object") {
        const d = doc as VerificationDoc;
        return d.label ?? d.name ?? d.path ?? null;
      }
      return null;
    })
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  return labels.length > 0 ? labels.join(", ") : "None attached";
}

export default async function PlatformGovernancePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facilities = await readFacilities(supabase);
  const isSuperAdmin = facilities.some((f) => f.role === "super_admin");

  if (!isSuperAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader
          kicker="Super Admin Governance"
          title="Organization approvals"
          subtitle="Organization verification and facility activation queue."
        />
        <Banner tone="warn">
          {refusal("insufficient_authority")} Only platform super administrators can review
          organization applications.
        </Banner>
        <SectionCard>
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="Platform governance is restricted"
            description="Switch to a super administrator account to review legal organization applications and activate facilities."
            actionHref="/"
            actionLabel="Return to workspace"
          />
        </SectionCard>
      </div>
    );
  }

  const { data: appData, error: listError } = await supabase.rpc(
    "api_list_organization_applications",
  );
  const applications = parseApplications(appData);
  const pending = applications.filter(
    (a) => (a.verification_status ?? a.status ?? "pending") === "pending",
  );
  const reviewed = applications.filter(
    (a) => (a.verification_status ?? a.status ?? "pending") !== "pending",
  );
  const verifiedCount = reviewed.filter(
    (a) => (a.verification_status ?? a.status) === "verified",
  ).length;
  const rejectedCount = reviewed.filter(
    (a) => (a.verification_status ?? a.status) === "rejected",
  ).length;

  const kpis: StatItem[] = [
    {
      label: "Pending review",
      value: pending.length,
      detail: pending.length > 0 ? "Awaiting license verification" : "Queue clear",
      tone: pending.length > 0 ? "warn" : "default",
    },
    {
      label: "Verified",
      value: verifiedCount,
      detail: "Active organizations on platform",
      tone: "accent",
    },
    {
      label: "Rejected",
      value: rejectedCount,
      detail: "Returned with recorded reason",
      tone: rejectedCount > 0 ? "danger" : "default",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Super Admin Governance"
        title="Organization approvals"
        subtitle="Review legal organization registrations, verify licensing references, and activate primary facilities."
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {sp.ok === "approved" && (
          <Banner>
            Organization approved. Primary facility is now active and the applicant has been granted
            facility administration access.
          </Banner>
        )}
        {sp.ok === "rejected" && (
          <Banner tone="warn">Organization application rejected with the recorded reason.</Banner>
        )}
        {listError && <Banner tone="warn">{refusal(listError.message)}</Banner>}
      </div>

      <SectionCard
        title={
          listError
            ? "Organizations awaiting approval"
            : `Organizations awaiting approval (${pending.length})`
        }
        titleId="pending-apps-heading"
        description="Verify SECP, PHC, PMDC, or NTN credentials before activating a facility."
      >
        {listError ? (
          <p role="status">Applications could not be loaded.</p>
        ) : pending.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
            title="No pending organization applications"
            description="Every submitted healthcare organization has been reviewed."
          />
        ) : (
          <ul className="space-y-4">
            {pending.map((app, index) => {
              const orgId = app.organization_id ?? app.id ?? "";
              const orgName =
                app.organization_name ?? app.org_name ?? app.legal_name ?? app.name ?? "—";
              const facilityName = app.facility_name ?? app.primary_facility_name ?? "—";
              const facilityType = app.facility_type ?? app.type ?? "—";
              const status = app.verification_status ?? app.status ?? "pending";

              return (
                <li
                  key={orgId || `pending-${index}`}
                  className="rounded-[var(--radius-md)] border border-line bg-sunken/40 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Building2
                          className="h-4 w-4 shrink-0 text-accent-ink"
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-semibold text-ink">{orgName}</h3>
                      </div>
                      <p className="mt-1 text-sm text-ink-2">
                        Primary facility:{" "}
                        <span className="font-medium text-ink">{facilityName}</span> (
                        <span className="capitalize">{facilityType}</span>)
                      </p>
                    </div>
                    <StatusBadge status={status} />
                  </div>

                  <dl className="mt-4 grid gap-3 border-t border-line/70 pt-4 text-xs text-ink-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                        Legal reg. no.
                      </dt>
                      <dd className="mt-1 font-mono font-medium text-ink-2">
                        {app.legal_registration_no ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                        City
                      </dt>
                      <dd className="mt-1 inline-flex items-center gap-1 text-ink-2">
                        <MapPin className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                        <span>{app.city ?? "—"}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                        Verification docs
                      </dt>
                      <dd className="mt-1 inline-flex items-center gap-1 text-ink-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                        <span>{formatDocs(app.verification_docs)}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                        Submitted
                      </dt>
                      <dd className="mt-1 font-mono tabular-nums text-ink-2">
                        {stamp(app.created_at)}
                      </dd>
                    </div>
                  </dl>

                  {orgId && (
                    <details className="mt-4 border-t border-line pt-4">
                      <summary className="cursor-pointer text-sm font-semibold text-accent-ink">
                        Review application for {orgName}
                      </summary>
                      <div className="mt-4 flex flex-wrap items-end gap-4">
                        <form action={reviewOrganizationApplication}>
                          <input type="hidden" name="organizationId" value={orgId} />
                          <input type="hidden" name="decision" value="approve" />
                          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Approve organization</span>
                          </SubmitButton>
                        </form>

                        <form
                          action={reviewOrganizationApplication}
                          className="flex flex-1 flex-wrap items-end gap-2"
                        >
                          <input type="hidden" name="organizationId" value={orgId} />
                          <input type="hidden" name="decision" value="reject" />
                          <label className="min-w-[220px] flex-1 text-sm">
                            <span className="mb-1 block text-xs font-medium text-ink-2">
                              Rejection reason
                            </span>
                            <input
                              name="reason"
                              required
                              placeholder="State missing license or verification mismatch"
                              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none"
                            />
                          </label>
                          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Reject</span>
                          </SubmitButton>
                        </form>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {!listError && <StatGrid items={kpis} />}

      <SectionCard
        title={listError ? "Reviewed applications" : `Reviewed applications (${reviewed.length})`}
        titleId="reviewed-apps-heading"
        description="Audit history of verified and rejected healthcare organization registrations."
        noPadding
      >
        {listError ? (
          <p className="p-4 text-sm text-ink-2">Application history could not be loaded.</p>
        ) : reviewed.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="No reviewed applications yet"
            description="Approved and rejected organization applications will appear here with their verification outcome."
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
              <caption className="sr-only">Reviewed organization applications</caption>
              <thead>
                <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Organization
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Legal reg. no.
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Primary facility
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    City
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Verification docs
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {reviewed.map((app, index) => {
                  const orgId = app.organization_id ?? app.id ?? `reviewed-${index}`;
                  const orgName =
                    app.organization_name ?? app.org_name ?? app.legal_name ?? app.name ?? "—";
                  const facilityName = app.facility_name ?? app.primary_facility_name ?? "—";
                  const facilityType = app.facility_type ?? app.type ?? "—";
                  const status = app.verification_status ?? app.status ?? "verified";

                  return (
                    <tr key={orgId} className="align-top transition-colors hover:bg-hover/60">
                      <td
                        data-label="Organization"
                        data-wide
                        className="px-5 py-3.5 font-medium text-ink"
                      >
                        {orgName}
                      </td>
                      <td
                        data-label="Legal reg. no."
                        className="px-5 py-3.5 font-mono text-xs text-ink-2"
                      >
                        {app.legal_registration_no ?? "—"}
                      </td>
                      <td data-label="Primary facility" className="px-5 py-3.5 text-ink-2">
                        {facilityName}{" "}
                        <span className="text-xs capitalize text-ink-3">({facilityType})</span>
                      </td>
                      <td data-label="City" className="px-5 py-3.5 text-ink-2">
                        {app.city ?? "—"}
                      </td>
                      <td data-label="Verification docs" className="px-5 py-3.5 text-xs text-ink-3">
                        {formatDocs(app.verification_docs)}
                      </td>
                      <td data-label="Status" className="px-5 py-3.5">
                        <StatusBadge status={status} />
                        {status === "rejected" && app.rejection_reason && (
                          <p className="mt-1.5 max-w-xs text-xs text-danger">
                            {app.rejection_reason}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
