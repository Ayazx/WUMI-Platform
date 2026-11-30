import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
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
  value ? value.slice(0, 16).replace("T", " ") : "—";

function parseApplications(data: unknown): OrganizationApplicationRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is OrganizationApplicationRow => item !== null && typeof item === "object",
  );
}

export default async function RegisterOrganizationPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const { data: appData, error: listError } = await supabase.rpc(
    "api_list_organization_applications",
  );
  const applications = parseApplications(appData);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Register organization</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          Submit your legal healthcare organization and primary facility for platform verification.
          Once verified, your facility becomes active and you can invite clinicians and staff.
        </p>
      </header>

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "submitted" && (
        <Banner>
          Organization application submitted. A platform administrator will verify your license
          details and activate your primary facility.
        </Banner>
      )}
      {listError && <Banner tone="warn">{refusal(listError.message)}</Banner>}

      <section
        aria-labelledby="register-org-heading"
        className="mb-8 rounded-[var(--radius-md)] border border-line bg-raised p-5"
      >
        <h2 id="register-org-heading" className="text-lg font-semibold text-ink">
          Organization &amp; primary facility details
        </h2>
        <p className="mt-1 max-w-prose text-xs text-ink-3">
          Provide the legal entity name and registration number (SECP, PHC, PMDC, or NTN) along with
          your first operational branch.
        </p>

        <form action={submitOrganizationApplication} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-ink-3">Organization legal name</span>
            <input
              name="orgName"
              required
              placeholder="e.g. Smile Center Healthcare Pvt Ltd"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-ink-3">Registration / license number</span>
            <input
              name="legalRegNo"
              required
              placeholder="e.g. PHC-LHR-2026-00412"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-ink-3">Primary facility name</span>
            <input
              name="facilityName"
              required
              placeholder="e.g. Smile Center Dental Clinic"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-ink-3">Facility type</span>
            <select
              name="facilityType"
              defaultValue="clinic"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="clinic">Clinic</option>
              <option value="dental">Dental clinic</option>
              <option value="hospital">Hospital</option>
              <option value="lab">Laboratory</option>
              <option value="pharmacy">Pharmacy</option>
            </select>
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-ink-3">City</span>
            <input
              name="city"
              required
              placeholder="e.g. Lahore"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-ink-3">Booking mode</span>
            <select
              name="bookingMode"
              defaultValue="both"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="appointments">Appointments</option>
              <option value="token">Walk-in tokens</option>
              <option value="both">Both appointments &amp; walk-in tokens</option>
            </select>
          </label>

          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-ink-3">Verification document reference</span>
            <input
              name="docLabel"
              placeholder="e.g. PMDC_Registration_2026.pdf or PHC certificate reference"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4"
            />
          </label>

          <div className="sm:col-span-2">
            <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-medium text-ink hover:bg-accent-hover">
              Submit organization application
            </SubmitButton>
          </div>
        </form>
      </section>

      <section aria-labelledby="applications-heading">
        <h2 id="applications-heading" className="mb-3 text-lg font-semibold text-ink">
          Your submitted applications
        </h2>

        {applications.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-3">
            No organization applications submitted yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line bg-raised">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
                  <th className="px-4 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Primary facility</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Registration no.</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Submitted</th>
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
                    <tr key={key} className="align-top">
                      <td className="px-4 py-3 font-medium text-ink">
                        <div>{orgName}</div>
                        {app.city && <div className="text-xs text-ink-3">{app.city}</div>}
                      </td>
                      <td className="px-4 py-3 text-ink-2">{facilityName}</td>
                      <td className="px-4 py-3 capitalize text-ink-2">{facilityType}</td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-2">
                        {app.legal_registration_no ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={status} />
                        {status === "rejected" && app.rejection_reason && (
                          <p className="mt-1 max-w-xs text-xs text-danger">
                            Reason: {app.rejection_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-3">{stamp(app.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
