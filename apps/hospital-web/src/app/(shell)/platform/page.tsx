import { Banner } from "@/components/ui/banner";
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
  value ? value.slice(0, 16).replace("T", " ") : "—";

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
      <div>
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-ink">Platform governance</h1>
          <p className="mt-1 max-w-prose text-sm text-ink-3">
            Organization verification and facility activation queue.
          </p>
        </header>
        <Banner tone="warn">
          {refusal("insufficient_authority")} Only platform super administrators can review
          organization applications.
        </Banner>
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

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Platform governance</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          Review legal organization registrations, verify licensing references, and activate primary
          facilities.
        </p>
      </header>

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

      <section aria-labelledby="pending-apps-heading" className="mb-8">
        <h2 id="pending-apps-heading" className="mb-3 text-lg font-semibold text-ink">
          Pending verification ({pending.length})
        </h2>

        {pending.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-3">
            No pending organization applications.
          </p>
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
                  className="rounded-[var(--radius-md)] border border-line bg-raised p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-ink">{orgName}</h3>
                      <p className="mt-0.5 text-sm text-ink-2">
                        Primary facility: <span className="font-medium">{facilityName}</span> (
                        <span className="capitalize">{facilityType}</span>)
                      </p>
                    </div>
                    <StatusBadge status={status} />
                  </div>

                  <dl className="mt-3 grid gap-2 text-xs text-ink-3 sm:grid-cols-4">
                    <div>
                      <dt className="uppercase tracking-wide text-ink-4">Legal reg. no.</dt>
                      <dd className="mt-0.5 font-mono text-ink-2">
                        {app.legal_registration_no ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wide text-ink-4">City</dt>
                      <dd className="mt-0.5 text-ink-2">{app.city ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wide text-ink-4">Verification docs</dt>
                      <dd className="mt-0.5 text-ink-2">{formatDocs(app.verification_docs)}</dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wide text-ink-4">Submitted</dt>
                      <dd className="mt-0.5 text-ink-2">{stamp(app.created_at)}</dd>
                    </div>
                  </dl>

                  {orgId && (
                    <div className="mt-4 flex flex-wrap items-end gap-4 border-t border-line pt-4">
                      <form action={reviewOrganizationApplication}>
                        <input type="hidden" name="organizationId" value={orgId} />
                        <input type="hidden" name="decision" value="approve" />
                        <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
                          Approve organization
                        </SubmitButton>
                      </form>

                      <form
                        action={reviewOrganizationApplication}
                        className="flex flex-1 flex-wrap items-end gap-2"
                      >
                        <input type="hidden" name="organizationId" value={orgId} />
                        <input type="hidden" name="decision" value="reject" />
                        <label className="min-w-[220px] flex-1 text-sm">
                          <span className="mb-1 block text-xs text-ink-3">Rejection reason</span>
                          <input
                            name="reason"
                            required
                            placeholder="State missing license or verification mismatch"
                            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-4"
                          />
                        </label>
                        <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger/20">
                          Reject
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="reviewed-apps-heading">
        <h2 id="reviewed-apps-heading" className="mb-3 text-lg font-semibold text-ink">
          Reviewed applications ({reviewed.length})
        </h2>

        {reviewed.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-3">
            No reviewed applications yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line bg-raised">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
                  <th className="px-4 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Legal reg. no.</th>
                  <th className="px-4 py-3 font-medium">Primary facility</th>
                  <th className="px-4 py-3 font-medium">City</th>
                  <th className="px-4 py-3 font-medium">Verification docs</th>
                  <th className="px-4 py-3 font-medium">Status</th>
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
                    <tr key={orgId} className="align-top">
                      <td className="px-4 py-3 font-medium text-ink">{orgName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-2">
                        {app.legal_registration_no ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-ink-2">
                        {facilityName}{" "}
                        <span className="text-xs capitalize text-ink-3">({facilityType})</span>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{app.city ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-ink-3">
                        {formatDocs(app.verification_docs)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={status} />
                        {status === "rejected" && app.rejection_reason && (
                          <p className="mt-1 max-w-xs text-xs text-danger">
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
      </section>
    </div>
  );
}
