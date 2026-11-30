import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  readFacilities,
  selectedFacility,
  selectedFacilityDetail,
} from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { acceptStaffInvite, approveStaffMember, createStaffInvite } from "./actions";

export const instant = false;

const ADMIN_ROLES = new Set(["clinic_admin", "hospital_admin", "lab_admin", "super_admin"]);

const INVITABLE_ROLES = [
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "lab_technician", label: "Lab technician" },
  { value: "lab_admin", label: "Lab administrator" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "clinic_admin", label: "Clinic administrator" },
  { value: "hospital_admin", label: "Hospital administrator" },
] as const;

type StaffInviteRow = {
  id?: string;
  invite_code?: string;
  code?: string;
  role?: string;
  invited_email?: string | null;
  email?: string | null;
  status?: string;
  expires_at?: string | null;
};

type AdminUserOverride = {
  permission: string;
  effect: string;
  facility_id?: string | null;
};

type AdminUserRow = {
  id: string;
  email: string;
  display_name?: string | null;
  role?: string | null;
  status: string;
  requested_role?: string | null;
  role_request_reason?: string | null;
  overrides?: AdminUserOverride[];
};

const stamp = (value: string | null | undefined) =>
  value ? value.slice(0, 16).replace("T", " ") : "—";

function parseArray<T>(data: unknown): T[] {
  if (!Array.isArray(data)) return [];
  return data.filter((item): item is T => item !== null && typeof item === "object");
}

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; code?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const [facilities, facility, facilityDetail] = await Promise.all([
    readFacilities(supabase),
    selectedFacility(supabase),
    selectedFacilityDetail(supabase),
  ]);

  const isAdmin =
    (facility ? ADMIN_ROLES.has(facility.role) : false) ||
    facilities.some((f) => ADMIN_ROLES.has(f.role));

  const activeFacilityId = facilityDetail?.id ?? facility?.organization_id ?? null;
  const activeFacilityName = facilityDetail?.name ?? facility?.name ?? null;

  const [
    { data: invitesData, error: invitesError },
    { data: usersData, error: usersError },
  ] = isAdmin
    ? await Promise.all([
        activeFacilityId
          ? supabase.rpc("api_list_staff_invites", { p_facility_id: activeFacilityId })
          : Promise.resolve({ data: [], error: null }),
        supabase.rpc("api_list_admin_users"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];

  const invites = parseArray<StaffInviteRow>(invitesData);
  const users = parseArray<AdminUserRow>(usersData);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Staff &amp; invites</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          {activeFacilityName
            ? `${activeFacilityName}. Join a facility with an invite code or manage staff memberships and roles.`
            : "Join a facility using an invite code from your administrator."}
        </p>
      </header>

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "joined" && (
        <Banner>Invite accepted. Your facility membership is now active.</Banner>
      )}
      {sp.ok === "invited" && (
        <Banner>
          Staff invite created.
          {sp.code ? (
            <>
              {" "}
              Share invite code <code className="font-mono font-semibold text-ink">{sp.code}</code>{" "}
              with the staff member.
            </>
          ) : null}
        </Banner>
      )}
      {sp.ok === "approved" && (
        <Banner>Staff member approved and role assigned.</Banner>
      )}

      {invitesError && <Banner tone="warn">{refusal(invitesError.message)}</Banner>}
      {usersError && <Banner tone="warn">{refusal(usersError.message)}</Banner>}

      <section
        aria-labelledby="accept-invite-heading"
        className="mb-8 rounded-[var(--radius-md)] border border-line bg-raised p-5"
      >
        <h2 id="accept-invite-heading" className="text-lg font-semibold text-ink">
          Accept an invite
        </h2>
        <p className="mt-1 max-w-prose text-xs text-ink-3">
          Received an invite code from a clinic, hospital, or lab administrator? Enter it below to
          join that facility in one step.
        </p>
        <form action={acceptStaffInvite} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 text-sm">
            <span className="mb-1 block text-ink-3">Invite code</span>
            <input
              name="inviteCode"
              required
              placeholder="e.g. WUMI-ABCD-1234"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 font-mono text-sm text-ink placeholder:text-ink-4"
            />
          </label>
          <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
            Join facility
          </SubmitButton>
        </form>
      </section>

      {isAdmin && (
        <>
          <section
            aria-labelledby="create-invite-heading"
            className="mb-8 rounded-[var(--radius-md)] border border-line bg-raised p-5"
          >
            <h2 id="create-invite-heading" className="text-lg font-semibold text-ink">
              Create staff invite
            </h2>
            {!activeFacilityId ? (
              <p className="mt-2 text-sm text-ink-3">
                Select an active facility in the header switcher before creating a staff invite.
              </p>
            ) : (
              <>
                <p className="mt-1 max-w-prose text-xs text-ink-3">
                  Generate a single-use invite code for{" "}
                  <span className="font-medium text-ink-2">{activeFacilityName}</span>. Optionally
                  bind the invite to a specific email address.
                </p>
                <form action={createStaffInvite} className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="min-w-[180px] text-sm">
                    <span className="mb-1 block text-ink-3">Role</span>
                    <select
                      name="role"
                      defaultValue="doctor"
                      className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink"
                    >
                      {INVITABLE_ROLES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-[240px] flex-1 text-sm">
                    <span className="mb-1 block text-ink-3">Invitee email (optional)</span>
                    <input
                      name="invitedEmail"
                      type="email"
                      placeholder="doctor@clinic.org"
                      className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-ink-4"
                    />
                  </label>
                  <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
                    Create invite
                  </SubmitButton>
                </form>
              </>
            )}
          </section>

          <section aria-labelledby="invites-table-heading" className="mb-8">
            <h2 id="invites-table-heading" className="mb-3 text-lg font-semibold text-ink">
              Active &amp; recent invites
            </h2>
            {invites.length === 0 ? (
              <p className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-3">
                No invites issued for this facility yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line bg-raised">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Expires</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {invites.map((invite, index) => {
                      const code = invite.invite_code ?? invite.code ?? "—";
                      const email = invite.invited_email ?? invite.email ?? null;
                      const status = invite.status ?? "pending";
                      return (
                        <tr key={invite.id ?? `${code}-${index}`}>
                          <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                            {code}
                          </td>
                          <td className="px-4 py-3 text-ink-2">
                            {(invite.role ?? "—").replace(/_/g, " ")}
                          </td>
                          <td className="px-4 py-3 text-ink-2">{email ?? "Any account"}</td>
                          <td className="px-4 py-3">
                            <StatusBadge status={status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-ink-3">
                            {stamp(invite.expires_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="staff-directory-heading">
            <h2 id="staff-directory-heading" className="mb-3 text-lg font-semibold text-ink">
              Facility staff directory
            </h2>
            {users.length === 0 ? (
              <p className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-3">
                No staff accounts are currently visible under your administrative scope.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line bg-raised">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
                      <th className="px-4 py-3 font-medium">Staff member</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Overrides</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {users.map((user) => {
                      const overrides = Array.isArray(user.overrides) ? user.overrides : [];
                      const defaultApproveRole =
                        user.requested_role &&
                        INVITABLE_ROLES.some((r) => r.value === user.requested_role)
                          ? user.requested_role
                          : "doctor";

                      return (
                        <tr key={user.id} className="align-top">
                          <td className="px-4 py-3">
                            <div className="font-medium text-ink">{user.email}</div>
                            {user.display_name && (
                              <div className="text-xs text-ink-3">{user.display_name}</div>
                            )}
                            {user.role_request_reason && (
                              <div className="mt-1 text-xs text-ink-3">
                                Request note: {user.role_request_reason}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-ink-2">
                            {(user.role ?? user.requested_role ?? "unassigned").replace(/_/g, " ")}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={user.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-ink-3">
                            {overrides.length === 0 ? (
                              "—"
                            ) : (
                              <ul className="space-y-1">
                                {overrides.map((ov, i) => (
                                  <li key={`${ov.permission}-${i}`} className="font-mono">
                                    {ov.effect}: {ov.permission}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {user.status === "pending" ? (
                              <form
                                action={approveStaffMember}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <input type="hidden" name="targetUserId" value={user.id} />
                                <select
                                  name="role"
                                  aria-label={`Assign role for ${user.email}`}
                                  defaultValue={defaultApproveRole}
                                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-1 text-xs text-ink"
                                >
                                  {INVITABLE_ROLES.map((item) => (
                                    <option key={item.value} value={item.value}>
                                      {item.label}
                                    </option>
                                  ))}
                                </select>
                                <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-medium text-ink hover:bg-accent-hover">
                                  Approve
                                </SubmitButton>
                              </form>
                            ) : (
                              <span className="text-xs text-ink-4">—</span>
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
        </>
      )}
    </div>
  );
}
