import { formatTimestamp } from "@/lib/clinic-time";
import tableStyles from "@/components/ui/desk-table.module.css";
import { ReviewForm } from "@/components/ui/review-form";
import { Building2, ClipboardList, Send } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { serverClaims } from "@/lib/auth/claims";
import { refusal } from "@/lib/errors";
import { readFacilitiesResult } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { submitOrganizationApplication } from "./actions";

export const instant = false;

type OrganizationApplicationRow = {
  id?: string;
  organization_id?: string;
  organization_name?: string;
  org_name?: string;
  legal_name?: string;
  name?: string;
  legal_registration_no?: string | null;
  facility_id?: string | null;
  facility_name?: string | null;
  primary_facility_name?: string | null;
  facility_type?: string | null;
  type?: string | null;
  city?: string | null;
  booking_mode?: string | null;
  verification_status?: string | null;
  status?: string | null;
  rejection_reason?: string | null;
  created_at?: string | null;
};

const stamp = (value: string | null | undefined) =>
  formatTimestamp(value);

function parseApplications(data: unknown): OrganizationApplicationRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is OrganizationApplicationRow => item !== null && typeof item === "object",
  );
}

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink focus:outline-none";

export default async function RegisterOrganizationPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; n?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const [{ data: appData, error: listError }, { facilities }, claims] = await Promise.all([
    supabase.rpc("api_list_organization_applications"),
    readFacilitiesResult(),
    serverClaims(supabase),
  ]);
  const applications = parseApplications(appData);
  const patientOnly = facilities.length === 0 && claims.role !== "super_admin";
  const latestStatus = applications[0]?.verification_status ?? applications[0]?.status ?? "pending";

  const pendingCount = applications.filter(
    (a) => (a.verification_status ?? a.status ?? "pending") === "pending",
  ).length;
  const verifiedCount = applications.filter(
    (a) => (a.verification_status ?? a.status) === "verified",
  ).length;

  const kpis: StatItem[] = [
    {
      label: "Submitted",
      value: applications.length,
      detail: "Total organization applications",
      tone: "default",
    },
    {
      label: "Pending review",
      value: pendingCount,
      detail: pendingCount > 0 ? "Awaiting platform verification" : "No pending items",
      tone: pendingCount > 0 ? "warn" : "default",
    },
    {
      label: "Verified",
      value: verifiedCount,
      detail: "Activated facilities",
      tone: "accent",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Organization Onboarding"
        title="Register organization"
        subtitle="Register your organization and its first facility. After approval you can invite your care team."
      />

      {patientOnly && (
        <p className="text-sm text-ink-2">
          Register the facility you own or manage. Wumi checks it before it goes live.
        </p>
      )}

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {sp.ok === "submitted" && (
          <Banner>
            Application received. Review status: <StatusBadge status={latestStatus} /> A platform
            administrator will verify your licence details and activate your primary facility.
            {patientOnly && " Your account stays a patient account until then."}
          </Banner>
        )}
        {listError && <Banner tone="warn">{refusal(listError.message)}</Banner>}
      </div>

      {!listError && <StatGrid items={kpis} />}

      <SectionCard
        title="Organization & primary facility details"
        titleId="register-org-heading"
        description="Provide the legal entity name and registration number (SECP, PHC, PMDC, or NTN) along with your first operational branch."
      >
        <ReviewForm
          key={sp.n ?? "form"}
          action={submitOrganizationApplication}
          title="Review organization application"
          description="Check the registered organization and its first facility. The platform team reviews your application before activation."
          confirmLabel="Submit application"
          fields={[
            ["orgName", "Organization"],
            ["legalRegNo", "Registration number"],
            ["facilityName", "Facility"],
            ["facilityType", "Facility type"],
            ["city", "City"],
            ["bookingMode", "Booking mode"],
            ["docLabel", "Document reference"],
          ]}
          className="grid gap-4 sm:grid-cols-2"
        >
          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Organization legal name
            </span>
            <input
              name="orgName"
              required
              placeholder="e.g. Smile Center Healthcare Pvt Ltd"
              className={INPUT_CLASS}
            />
          </label>

          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Registration / license number
            </span>
            <input
              name="legalRegNo"
              required
              placeholder="e.g. PHC-LHR-2026-00412"
              className={`${INPUT_CLASS} font-mono`}
            />
          </label>

          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Primary facility name
            </span>
            <input
              name="facilityName"
              required
              placeholder="e.g. Smile Center Dental Clinic"
              className={INPUT_CLASS}
            />
          </label>

          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">Facility type</span>
            <select name="facilityType" defaultValue="clinic" className={INPUT_CLASS}>
              <option value="clinic">Clinic</option>
              <option value="dental">Dental clinic</option>
              <option value="hospital">Hospital</option>
              <option value="lab">Laboratory</option>
              <option value="pharmacy">Pharmacy</option>
            </select>
          </label>

          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">City</span>
            <input name="city" required placeholder="e.g. Lahore" className={INPUT_CLASS} />
          </label>

          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">Booking mode</span>
            <select name="bookingMode" defaultValue="both" className={INPUT_CLASS}>
              <option value="appointments">Appointments</option>
              <option value="token">Walk-in tokens</option>
              <option value="both">Both appointments &amp; walk-in tokens</option>
            </select>
          </label>

          <label className="text-sm sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Verification document reference
            </span>
            <input
              name="docLabel"
              placeholder="e.g. PMDC_Registration_2026.pdf or PHC certificate reference"
              className={INPUT_CLASS}
            />
          </label>

          <div className="pt-1 sm:col-span-2">
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Review application</span>
            </SubmitButton>
          </div>
        </ReviewForm>
      </SectionCard>

      <SectionCard
        title="Your submitted applications"
        titleId="applications-heading"
        description="Track verification status and activation decisions for your submitted organizations."
        noPadding
      >
        {listError ? (
          <p role="status">Application history is unavailable.</p>
        ) : applications.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
            title="No organization applications submitted yet"
            description="Complete the registration form above to submit your legal entity and primary facility for platform verification."
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
              <caption className="sr-only">Your submitted organization applications</caption>
              <thead>
                <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Organization
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Primary facility
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Registration no.
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Submitted
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {applications.map((app, index) => {
                  const key = app.organization_id ?? app.id ?? `app-${index}`;
                  const orgName =
                    app.organization_name ?? app.org_name ?? app.legal_name ?? app.name ?? "—";
                  const facilityName = app.facility_name ?? app.primary_facility_name ?? "—";
                  const facilityType = app.facility_type ?? app.type ?? "—";
                  const status = app.verification_status ?? app.status ?? "pending";

                  return (
                    <tr key={key} className="align-top transition-colors hover:bg-hover/60">
                      <td
                        data-label="Organization"
                        data-wide
                        className="px-5 py-3.5 font-medium text-ink"
                      >
                        <div className="flex items-center gap-2">
                          <Building2
                            className="h-4 w-4 shrink-0 text-accent-ink"
                            aria-hidden="true"
                          />
                          <span>{orgName}</span>
                        </div>
                        {app.city && (
                          <div className="mt-0.5 pl-6 text-xs text-ink-3">{app.city}</div>
                        )}
                      </td>
                      <td data-label="Primary facility" className="px-5 py-3.5 text-ink-2">
                        {facilityName}
                      </td>
                      <td data-label="Type" className="px-5 py-3.5 capitalize text-ink-2">
                        {facilityType}
                      </td>
                      <td
                        data-label="Registration no."
                        className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-ink-2"
                      >
                        {app.legal_registration_no ?? "—"}
                      </td>
                      <td data-label="Status" className="px-5 py-3.5">
                        <StatusBadge status={status} />
                        {status === "rejected" && app.rejection_reason && (
                          <p className="mt-1.5 max-w-xs text-xs text-danger">
                            Reason: {app.rejection_reason}
                          </p>
                        )}
                      </td>
                      <td
                        data-label="Submitted"
                        className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-3"
                      >
                        {stamp(app.created_at)}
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
