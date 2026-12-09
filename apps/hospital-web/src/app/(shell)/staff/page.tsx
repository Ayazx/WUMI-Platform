import { formatTimestamp } from "@/lib/clinic-time";
import tableStyles from "@/components/ui/desk-table.module.css";
import Link from "next/link";
import {
  CheckCircle2,
  KeyRound,
  Mail,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { CopyButton } from "@/components/ui/copy-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { readFacilities, selectedFacility, selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { acceptStaffInvite, approveStaffMember, createStaffInvite } from "./actions";

export const instant = false;

// Without an active facility, fall back to the roles the database gives staff.manage.
const ADMIN_ROLES = new Set(["clinic_admin", "hospital_admin", "lab_admin", "super_admin"]);
const LAB_ROLES = new Set(["lab_technician", "lab_admin"]);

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

type PermissionCatalogItem = {
  permission: string;
  description?: string | null;
};

type RolePermissionItem = {
  role: string;
  permission: string;
};

type PermissionCatalog = {
  permissions: PermissionCatalogItem[];
  role_permissions: RolePermissionItem[];
};

const stamp = (value: string | null | undefined) =>
  formatTimestamp(value);

function parseArray<T>(data: unknown): T[] {
  if (!Array.isArray(data)) return [];
  return data.filter((item): item is T => item !== null && typeof item === "object");
}

function parseCatalog(data: unknown): PermissionCatalog {
  if (!data || typeof data !== "object") {
    return { permissions: [], role_permissions: [] };
  }
  const obj = data as Record<string, unknown>;
  return {
    permissions: parseArray<PermissionCatalogItem>(obj.permissions),
    role_permissions: parseArray<RolePermissionItem>(obj.role_permissions),
  };
}

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink focus:outline-none";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const [facilities, facility, facilityDetail] = await Promise.all([
    readFacilities(supabase),
    selectedFacility(supabase),
    selectedFacilityDetail(supabase),
  ]);

  const activeFacilityId = facilityDetail?.id ?? facility?.organization_id ?? null;
  // The active facility decides, by permission: a solo owner holds staff.manage as a grant, not a role.
  const isAdmin = facility && activeFacilityId
    ? (await supabase.rpc("api_has_permission", { p_permission: "staff.manage", p_facility_id: activeFacilityId })).data === true
    : facilities.some((f) => ADMIN_ROLES.has(f.role));
  const invitableRoles = facilityDetail?.type === "lab"
    ? INVITABLE_ROLES.filter((r) => LAB_ROLES.has(r.value))
    : facilityDetail?.type && facilityDetail.type !== "hospital"
      ? INVITABLE_ROLES.filter((r) => r.value !== "hospital_admin")
      : INVITABLE_ROLES;
  const activeFacilityName = facilityDetail?.name ?? facility?.name ?? null;

  const [
    { data: invitesData, error: invitesError },
    { data: usersData, error: usersError },
    { data: catalogData, error: catalogError },
  ] = isAdmin
    ? await Promise.all([
        activeFacilityId
          ? supabase.rpc("api_list_staff_invites", { p_facility_id: activeFacilityId })
          : Promise.resolve({ data: [], error: null }),
        supabase.rpc("api_list_admin_users"),
        supabase.rpc("api_get_permission_catalog"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
        { data: null, error: null },
      ];

  const invites = parseArray<StaffInviteRow>(invitesData);
  const users = parseArray<AdminUserRow>(usersData);
  const catalog = parseCatalog(catalogData);
  const permissionDescriptions = new Map<string, string>(
    catalog.permissions.map((p) => [p.permission, p.description ?? ""]),
  );
  const permissionsByRole = new Map<string, string[]>();
  for (const item of catalog.role_permissions) {
    const list = permissionsByRole.get(item.role) ?? [];
    list.push(item.permission);
    permissionsByRole.set(item.role, list);
  }
  const roleCatalogEntries = Array.from(permissionsByRole.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  const activeStaffCount = users.filter(
    (u) => u.status !== "pending" && u.status !== "suspended",
  ).length;
  const pendingApprovalCount = users.filter((u) => u.status === "pending").length;
  const activeInvitesCount = invites.filter((inv) => {
    const s = (inv.status ?? "pending").toLowerCase();
    return s === "pending" || s === "active" || s === "open";
  }).length;

  const kpis: StatItem[] = [
    {
      label: "Active staff",
      value: activeStaffCount,
      detail: `${users.length} total accounts in scope`,
      tone: "accent",
    },
    {
      label: "Pending approvals",
      value: pendingApprovalCount,
      detail: pendingApprovalCount > 0 ? "Awaiting role assignment" : "All requests reviewed",
      tone: pendingApprovalCount > 0 ? "warn" : "default",
    },
    {
      label: "Active invites",
      value: activeInvitesCount,
      detail: `${invites.length} issued for this facility`,
      tone: "default",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Workforce & Access"
        title="Staff & invites"
        subtitle={
          activeFacilityName
            ? `${activeFacilityName}. Join a facility with an invite code or manage staff memberships and roles.`
            : "Join a facility using an invite code from your administrator."
        }
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {sp.ok === "joined" && (
          <Banner>Invite accepted. Your facility membership is now active.</Banner>
        )}
        {sp.ok === "invited" && (
          <Banner>
            Staff invite created. <a className="underline" href="#invites-table-heading">Open staff invites</a> to copy the code.
          </Banner>
        )}
        {sp.ok === "approved" && <Banner>Staff member approved and role assigned.</Banner>}
        {invitesError && <Banner tone="warn">{refusal(invitesError.message)}</Banner>}
        {usersError && <Banner tone="warn">{refusal(usersError.message)}</Banner>}
        {catalogError && <Banner tone="warn">{refusal(catalogError.message)}</Banner>}
      </div>

      {isAdmin && !usersError && !invitesError && <StatGrid items={kpis} />}

      <div className={isAdmin ? "grid gap-6 lg:grid-cols-2" : ""}>
        {isAdmin && (
          <SectionCard
            title="Invite a staff member"
            titleId="create-invite-heading"
            description={
              activeFacilityName
                ? `Generate a single-use invite code for ${activeFacilityName}. Optionally bind the invite to a specific email address.`
                : "Select an active facility in the header switcher before creating a staff invite."
            }
          >
            {!activeFacilityId ? (
              <p className="text-sm text-ink-3">
                Select an active facility in the header switcher before creating a staff invite.
              </p>
            ) : (
              <div className="space-y-3">
                <form action={createStaffInvite} className="flex flex-wrap items-end gap-3">
                  <label className="min-w-[170px] flex-1 text-sm">
                    <span className="mb-1.5 block text-xs font-medium text-ink-2">Role</span>
                    <select name="role" defaultValue={invitableRoles[0].value} className={INPUT_CLASS}>
                      {invitableRoles.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-[210px] flex-1 text-sm">
                    <span className="mb-1.5 block text-xs font-medium text-ink-2">
                      Invitee email (optional)
                    </span>
                    <input
                      name="invitedEmail"
                      autoComplete="off"
                      type="email"
                      placeholder="doctor@clinic.org"
                      className={INPUT_CLASS}
                    />
                  </label>
                  <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Create invite</span>
                  </SubmitButton>
                </form>
                <a
                  href="#permission-catalog-heading"
                  className="inline-block text-sm text-accent-ink underline"
                >
                  What each role can do
                </a>
              </div>
            )}
          </SectionCard>
        )}
        <SectionCard
          title="Accept an invite"
          titleId="accept-invite-heading"
          description="Received an invite code from a clinic, hospital, or lab administrator? Enter it below to join that facility in one step."
        >
          <form action={acceptStaffInvite} className="flex flex-wrap items-end gap-3">
            <label className="min-w-[220px] flex-1 text-sm">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">Invite code</span>
              <input
                name="inviteCode"
                autoComplete="off"
                required
                placeholder="e.g. WUMI-ABCD-1234"
                className={`${INPUT_CLASS} font-mono`}
              />
            </label>
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Join facility</span>
            </SubmitButton>
          </form>
        </SectionCard>
      </div>

      {isAdmin && (
        <>
          <SectionCard
            title="Facility staff directory"
            titleId="staff-directory-heading"
            description="Review active members, inspect permission overrides, and approve pending access requests."
            noPadding
          >
            {usersError ? (
              <p className="p-4 text-sm text-ink-2">Staff accounts could not be loaded.</p>
            ) : users.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" aria-hidden="true" />}
                title="No staff members to show"
                description="No staff accounts are currently visible under your administrative scope."
              />
            ) : (
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Scrollable table"
              >
                <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
                  <caption className="sr-only">Facility staff directory</caption>
                  <thead>
                    <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                      <th scope="col" className="px-5 py-3 font-medium">
                        Staff member
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Role
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Overrides
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Action
                      </th>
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
                        <tr key={user.id} className="align-top transition-colors hover:bg-hover/60">
                          <td data-label="Staff member" data-wide className="px-5 py-3.5">
                            <Link
                              href={`/staff/${user.id}`}
                              className="font-medium text-ink underline-offset-2 transition-colors hover:text-accent-ink hover:underline"
                            >
                              {user.email}
                            </Link>
                            {user.display_name && (
                              <div className="mt-0.5 text-xs text-ink-3">
                                <Link
                                  href={`/staff/${user.id}`}
                                  className="hover:text-accent-ink hover:underline"
                                >
                                  {user.display_name}
                                </Link>
                              </div>
                            )}
                            {user.role_request_reason && (
                              <div className="mt-1 text-xs text-ink-3">
                                Request note: {user.role_request_reason}
                              </div>
                            )}
                          </td>
                          <td data-label="Role" className="px-5 py-3.5 capitalize text-ink-2">
                            {(user.role ?? user.requested_role ?? "unassigned").replace(/_/g, " ")}
                          </td>
                          <td data-label="Status" className="px-5 py-3.5">
                            <StatusBadge status={user.status} />
                          </td>
                          <td data-label="Overrides" className="px-5 py-3.5 text-xs text-ink-3">
                            {overrides.length === 0 ? (
                              <span className="text-ink-4">—</span>
                            ) : (
                              <ul className="space-y-1">
                                {overrides.map((ov, i) => (
                                  <li
                                    key={`${ov.permission}-${i}`}
                                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] text-ink-2"
                                  >
                                    <ShieldCheck
                                      className="h-3 w-3 text-accent-ink"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {ov.effect}: {ov.permission}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td data-label="Action" data-wide className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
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
                                    className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent-ink focus:outline-none"
                                  >
                                    {INVITABLE_ROLES.map((item) => (
                                      <option key={item.value} value={item.value}>
                                        {item.label}
                                      </option>
                                    ))}
                                  </select>
                                  <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
                                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Approve</span>
                                  </SubmitButton>
                                </form>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs text-ink-3">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-success"
                                    aria-hidden="true"
                                  />
                                  <span>Active</span>
                                </span>
                              )}
                              <Link
                                href={`/staff/${user.id}`}
                                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                              >
                                <span>Manage →</span>
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Active & recent invites"
            titleId="invites-table-heading"
            description="Single-use facility invite codes issued for clinicians and operational staff."
            noPadding
          >
            {invitesError ? (
              <p className="p-4 text-sm text-ink-2">Invites could not be loaded.</p>
            ) : invites.length === 0 ? (
              <EmptyState
                icon={<Mail className="h-5 w-5" aria-hidden="true" />}
                title="No invites issued yet"
                description="Create a single-use invite code above to onboard doctors, nurses, lab staff, or pharmacists into this facility."
              />
            ) : (
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Scrollable table"
              >
                <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
                  <caption className="sr-only">Active and recent staff invites</caption>
                  <thead>
                    <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                      <th scope="col" className="px-5 py-3 font-medium">
                        Code
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Role
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Email
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Expires
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {invites.map((invite, index) => {
                      const code = invite.invite_code ?? invite.code ?? "—";
                      const email = invite.invited_email ?? invite.email ?? null;
                      const status = invite.status ?? "pending";
                      return (
                        <tr
                          key={invite.id ?? `${code}-${index}`}
                          className="transition-colors hover:bg-hover/60"
                        >
                          <td
                            data-label="Code"
                            className="px-5 py-3 font-mono text-xs font-semibold text-ink"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span>{code}</span>
                              {code !== "—" && <CopyButton value={code} label="Copy invite code" />}
                            </span>
                          </td>
                          <td data-label="Role" className="px-5 py-3 capitalize text-ink-2">
                            {(invite.role ?? "—").replace(/_/g, " ")}
                          </td>
                          <td data-label="Email" className="px-5 py-3 text-ink-2">
                            {email ?? "Any account"}
                          </td>
                          <td data-label="Status" className="px-5 py-3">
                            <StatusBadge status={status} />
                          </td>
                          <td
                            data-label="Expires"
                            className="px-5 py-3 font-mono text-xs tabular-nums text-ink-3"
                          >
                            {stamp(invite.expires_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="What each role can do"
            titleId="permission-catalog-heading"
            description="Read-only reference of default permissions assigned to each facility role. Open any staff member above to apply per-user overrides."
            noPadding
          >
            {roleCatalogEntries.length === 0 ? (
              <EmptyState
                icon={<Shield className="h-5 w-5" aria-hidden="true" />}
                title="Permission catalog unavailable"
                description="No role-to-permission mappings were returned for this account."
              />
            ) : (
              <div className="divide-y divide-line">
                {roleCatalogEntries.map(([role, perms]) => (
                  <div
                    key={role}
                    className="grid gap-3 px-5 py-4 sm:grid-cols-[200px_1fr] sm:items-start"
                  >
                    <div>
                      <div className="text-sm font-semibold capitalize text-ink">
                        {role.replace(/_/g, " ")}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-ink-4">
                        {perms.length} default {perms.length === 1 ? "permission" : "permissions"}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {perms.map((perm) => (
                        <span
                          key={`${role}-${perm}`}
                          title={permissionDescriptions.get(perm) || undefined}
                          className="inline-flex items-center rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] text-ink-2"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
