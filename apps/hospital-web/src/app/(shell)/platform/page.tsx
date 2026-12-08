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
import { addOrganizationFacility, grantSupportAccess, reviewOrganizationApplication } from "./actions";

const HQ_FACILITY_ID = "00000000-0000-0000-0000-000000000001";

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
  facilities?: { id: string; name: string; type: string | null; status: string }[];
};

const FACILITY_TYPES = [
  ["clinic", "Clinic"], ["dental", "Dental clinic"], ["hospital", "Hospital"], ["lab", "Laboratory"], ["pharmacy", "Pharmacy"],
] as const;
const fieldInput = "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";
const fieldLabel = "grid min-w-0 gap-1.5 text-xs font-medium text-ink-2";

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
        {sp.ok === "facility_added" && (
          <Banner>
            Facility added and active. The organization&apos;s administrator can now switch to it and invite its staff.
          </Banner>
        )}
        {sp.ok === "support_access" && (
          <Banner>
            Support access is open and audited. Switch to that facility to act on the request; access closes by itself when the time runs out.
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
                    Facilities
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
                        className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-ink-2"
                      >
                        {app.legal_registration_no ?? "—"}
                      </td>
                      <td data-label="Facilities" className="px-5 py-3.5 text-ink-2">
                        {(app.facilities?.length ? app.facilities : [{ id: orgId, name: facilityName, type: facilityType, status: "" }]).map((f) => (
                          <span key={f.id} className="block">
                            {f.name} <span className="text-xs capitalize text-ink-3">({f.type ?? "—"})</span>
                          </span>
                        ))}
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
      {!listError && reviewed.some((a) => (a.verification_status ?? a.status) === "verified") && (
        <SectionCard
          title="Add a facility to an approved organization"
          titleId="add-facility-heading"
          description="For a hospital's own lab or pharmacy, or a lab network's collection branch. Check the facility's own licence first. The organization's administrator runs the new facility."
        >
          <form action={addOrganizationFacility} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={fieldLabel}>Organization
              <select name="organizationId" required className={fieldInput}>
                {reviewed.filter((a) => (a.verification_status ?? a.status) === "verified").map((a) => (
                  <option key={a.organization_id ?? a.id} value={a.organization_id ?? a.id}>
                    {a.organization_name ?? a.org_name ?? a.legal_name ?? a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>Facility name
              <input name="facilityName" required maxLength={200} className={fieldInput} />
            </label>
            <label className={fieldLabel}>Facility type
              <select name="facilityType" required defaultValue="lab" className={fieldInput}>
                {FACILITY_TYPES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </label>
            <label className={fieldLabel}>City
              <input name="city" maxLength={80} className={fieldInput} />
            </label>
            <label className={fieldLabel}>Booking mode
              <select name="bookingMode" defaultValue="appointments" className={fieldInput}>
                <option value="appointments">Appointments</option>
                <option value="token">Walk-in tokens</option>
                <option value="both">Both appointments &amp; walk-ins</option>
              </select>
            </label>
            <label className={fieldLabel}>Licence checked (reason)
              <input name="reason" required minLength={5} maxLength={500} placeholder="PHC licence 12345 seen" className={fieldInput} />
            </label>
            <div className="sm:col-span-2 lg:col-span-3">
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>Add facility</span>
              </SubmitButton>
            </div>
          </form>
        </SectionCard>
      )}
      <SectionCard
        title="Open support access to a facility"
        titleId="support-access-heading"
        description="Needed before Wumi support can act inside a facility, for example to remove a permission that comes with a staff member's role. Every opening is audited and closes by itself."
      >
        <form action={grantSupportAccess} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={fieldLabel}>Facility
            <select name="facilityId" required className={fieldInput}>
              {facilities.filter((f) => f.role === "super_admin" && f.organization_id !== HQ_FACILITY_ID).map((f) => (
                <option key={f.organization_id} value={f.organization_id}>{f.name}</option>
              ))}
            </select>
          </label>
          <label className={fieldLabel}>Support ticket
            <input name="ticketRef" required minLength={3} maxLength={80} placeholder="SUP-1042" className={fieldInput} />
          </label>
          <label className={fieldLabel}>Minutes
            <input name="minutes" type="number" required min={1} max={240} defaultValue={60} className={fieldInput} />
          </label>
          <label className={fieldLabel}>Reason
            <input name="reason" required minLength={10} maxLength={500} placeholder="Admin asked to remove billing from a nurse" className={fieldInput} />
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-hover">
              <span>Open support access</span>
            </SubmitButton>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
