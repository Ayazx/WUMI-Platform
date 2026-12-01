import {
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  readFacilities,
  selectedFacility,
  selectedFacilityDetail,
} from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { approveStaffDetail, clearStaffOverride, setStaffOverride } from "./actions";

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

type AdminUserOverride = {
  permission: string;
  effect: string;
  facility_id?: string | null;
};

type AdminUserSpecialty = {
  code: string;
  display: string;
  is_primary?: boolean;
};

type AdminUserRow = {
  id: string;
  email: string;
  display_name?: string | null;
  role?: string | null;
  status: string;
  requested_role?: string | null;
  role_request_reason?: string | null;
  specialties?: AdminUserSpecialty[];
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

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink focus:outline-none";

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

export default async function StaffDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { userId } = await params;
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

  const facilityNameById = new Map<string, string>();
  for (const f of facilities) {
    facilityNameById.set(f.organization_id, f.name);
  }
  if (facilityDetail?.id) {
    facilityNameById.set(facilityDetail.id, facilityDetail.name);
  }

  if (!isAdmin) {
    return (
      <div className="space-y-8">
        <PageHeader
          kicker="Workforce & Access"
          title="Staff member"
          backHref="/staff"
          backLabel="Back to staff & invites"
        />
        <SectionCard>
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5 text-warn" aria-hidden="true" />}
            title="Administrator access required"
            description="Only clinic, hospital, laboratory, or system administrators can inspect staff accounts and manage permission overrides."
            actionHref="/staff"
            actionLabel="Return to staff & invites"
          />
        </SectionCard>
      </div>
    );
  }

  const [
    { data: usersData, error: usersError },
    { data: catalogData, error: catalogError },
  ] = await Promise.all([
    supabase.rpc("api_list_admin_users"),
    supabase.rpc("api_get_permission_catalog"),
  ]);

  const users = parseArray<AdminUserRow>(usersData);
  const catalog = parseCatalog(catalogData);
  const user = users.find((u) => u.id === userId) ?? null;

  if (!user) {
    return (
      <div className="space-y-8">
        <PageHeader
          kicker="Workforce & Access"
          title="Staff member not found"
          backHref="/staff"
          backLabel="Back to staff & invites"
        />
        {usersError && <Banner tone="warn">{refusal(usersError.message)}</Banner>}
        <SectionCard>
          <EmptyState
            icon={<UserX className="h-5 w-5 text-warn" aria-hidden="true" />}
            title="Account not visible in your scope"
            description="This staff account does not exist or falls outside your administrative facility scope."
            actionHref="/staff"
            actionLabel="Return to staff & invites"
          />
        </SectionCard>
      </div>
    );
  }

  const overrides = Array.isArray(user.overrides) ? user.overrides : [];
  const specialties = Array.isArray(user.specialties) ? user.specialties : [];
  const permissionDescriptions = new Map<string, string>(
    catalog.permissions.map((p) => [p.permission, p.description ?? ""]),
  );

  const effectiveRole = user.role ?? user.requested_role ?? null;
  const roleDefaultPermissions = effectiveRole
    ? catalog.role_permissions
        .filter((rp) => rp.role === effectiveRole)
        .map((rp) => rp.permission)
    : [];

  const defaultApproveRole =
    user.requested_role && INVITABLE_ROLES.some((r) => r.value === user.requested_role)
      ? user.requested_role
      : "doctor";

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Workforce & Access"
        title={user.display_name || user.email}
        subtitle={
          user.display_name
            ? `${user.email} · Manage role approval and per-permission overrides.`
            : "Manage role approval and per-permission overrides for this staff account."
        }
        backHref="/staff"
        backLabel="Back to staff & invites"
        actions={
          <>
            <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-2">
              {(user.role ?? user.requested_role ?? "unassigned").replace(/_/g, " ")}
            </span>
            <StatusBadge status={user.status} />
          </>
        }
      />

      <div>
        {sp.err === "reauth_failed" && (
          <Banner tone="warn">
            Step-up password verification failed. Your password was not accepted, so no permission
            override was written. (reauth_failed)
          </Banner>
        )}
        {sp.err && sp.err !== "reauth_failed" && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {sp.ok === "approved" && (
          <Banner>Staff member approved and role assigned.</Banner>
        )}
        {sp.ok === "override_set" && (
          <Banner>Permission override applied and recorded in the audit log.</Banner>
        )}
        {sp.ok === "override_cleared" && (
          <Banner>Permission override cleared.</Banner>
        )}
        {usersError && <Banner tone="warn">{refusal(usersError.message)}</Banner>}
        {catalogError && <Banner tone="warn">{refusal(catalogError.message)}</Banner>}
      </div>

      {user.status === "pending" && (
        <SectionCard
          title="Pending access approval"
          titleId="pending-approval-heading"
          description="This account is awaiting administrator review. Assign a facility role to activate access."
        >
          <div className="space-y-4">
            {(user.requested_role || user.role_request_reason) && (
              <dl className="grid gap-3 rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-3.5 text-sm sm:grid-cols-2">
                {user.requested_role && (
                  <div>
                    <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                      Requested role
                    </dt>
                    <dd className="mt-1 font-medium capitalize text-ink">
                      {user.requested_role.replace(/_/g, " ")}
                    </dd>
                  </div>
                )}
                {user.role_request_reason && (
                  <div>
                    <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                      Request note
                    </dt>
                    <dd className="mt-1 text-ink-2">{user.role_request_reason}</dd>
                  </div>
                )}
              </dl>
            )}

            <form action={approveStaffDetail} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="targetUserId" value={user.id} />
              <label className="min-w-[200px] flex-1 max-w-xs text-sm">
                <span className="mb-1.5 block text-xs font-medium text-ink-2">Assign role</span>
                <select name="role" defaultValue={defaultApproveRole} className={INPUT_CLASS}>
                  {INVITABLE_ROLES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Approve &amp; assign role</span>
              </SubmitButton>
            </form>
          </div>
        </SectionCard>
      )}

      {specialties.length > 0 && (
        <SectionCard
          title="Recorded specialties"
          titleId="specialties-heading"
          description="Clinical specialties linked to this practitioner profile."
        >
          <div className="flex flex-wrap gap-2">
            {specialties.map((s) => (
              <span
                key={s.code}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium ${
                  s.is_primary
                    ? "border-accent-ink/35 bg-accent-surface text-accent-ink"
                    : "border-line-strong bg-raised text-ink-2"
                }`}
              >
                <span>{s.display}</span>
                {s.is_primary && (
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em]">
                    Primary
                  </span>
                )}
              </span>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title={`Active permission overrides · ${overrides.length}`}
          titleId="active-overrides-heading"
          description="Explicit grants or denies layered on top of this staff member's role defaults. Deny overrides take precedence."
          noPadding
        >
          {overrides.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              title="No active overrides"
              description="This account currently inherits only the default permissions of its assigned role."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">Active permission overrides</caption>
                <thead>
                  <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                    <th scope="col" className="px-5 py-3 font-medium">
                      Permission
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Effect
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Scope
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {overrides.map((ov, idx) => {
                    const isDeny = ov.effect === "deny";
                    const desc = permissionDescriptions.get(ov.permission);
                    const scopeLabel = ov.facility_id
                      ? (facilityNameById.get(ov.facility_id) ?? ov.facility_id.slice(0, 8))
                      : "Global";

                    return (
                      <tr
                        key={`${ov.permission}-${ov.facility_id ?? "global"}-${idx}`}
                        className="align-top transition-colors hover:bg-hover/60"
                      >
                        <td className="px-5 py-3">
                          <div className="font-mono text-xs font-semibold text-ink">
                            {ov.permission}
                          </div>
                          {desc && <div className="mt-0.5 text-xs text-ink-3">{desc}</div>}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                              isDeny
                                ? "border-danger/35 bg-danger-surface text-danger"
                                : "border-success/35 bg-success-surface text-success"
                            }`}
                          >
                            {isDeny ? (
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            )}
                            {ov.effect}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-xs text-ink-2">{scopeLabel}</td>
                        <td className="px-5 py-3 text-right">
                          <form action={clearStaffOverride} className="inline-flex items-center gap-2">
                            <input type="hidden" name="targetUserId" value={user.id} />
                            <input type="hidden" name="permission" value={ov.permission} />
                            <input
                              type="hidden"
                              name="facilityId"
                              value={ov.facility_id ?? ""}
                            />
                            <PasswordInput
                              name="stepupPassword"
                              required
                              autoComplete="current-password"
                              placeholder="Password"
                              aria-label={`Confirm password to clear ${ov.permission}`}
                              className="h-7 w-32 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 text-xs text-ink"
                            />
                            <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:border-danger/40 hover:bg-danger-surface hover:text-danger">
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Clear</span>
                            </SubmitButton>
                          </form>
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
          title="Apply permission override"
          titleId="apply-override-heading"
          description={
            activeFacilityName
              ? `Step-up password required. Scoped to ${activeFacilityName} and logged in the security audit trail.`
              : "Step-up password required. Changes are logged in the security audit trail."
          }
        >
          <form action={setStaffOverride} className="space-y-4">
            <input type="hidden" name="targetUserId" value={user.id} />
            <input type="hidden" name="facilityId" value={activeFacilityId ?? ""} />

            <label className="block text-sm">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">Permission</span>
              <select
                name="permission"
                required
                defaultValue={catalog.permissions[0]?.permission ?? ""}
                className={INPUT_CLASS}
              >
                {catalog.permissions.length === 0 ? (
                  <option value="">No permissions available</option>
                ) : (
                  catalog.permissions.map((item) => (
                    <option key={item.permission} value={item.permission}>
                      {item.description
                        ? `${item.permission} — ${item.description}`
                        : item.permission}
                    </option>
                  ))
                )}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-xs font-medium text-ink-2">Effect</span>
                <select name="effect" defaultValue="grant" className={INPUT_CLASS}>
                  <option value="grant">Grant permission</option>
                  <option value="deny">Deny permission</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1.5 block text-xs font-medium text-ink-2">Reason</span>
                <input
                  name="reason"
                  type="text"
                  placeholder="Justification (10+ chars for deny)"
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-3.5">
              <div className="text-sm">
                <label
                  htmlFor="staff-stepup-password"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-2"
                >
                  <Lock className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                  <span>Confirm with your password (step-up)</span>
                </label>
                <PasswordInput
                  id="staff-stepup-password"
                  name="stepupPassword"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your account password"
                  className={INPUT_CLASS}
                />
              </div>
              <p className="mt-1.5 text-xs text-ink-3">
                Permission overrides are high-privilege security actions and require fresh password
                verification.
              </p>
            </div>

            <div className="flex items-center justify-end">
              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Apply override</span>
              </SubmitButton>
            </div>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title={
          effectiveRole
            ? `Default permissions for ${effectiveRole.replace(/_/g, " ")}`
            : "Role default permissions"
        }
        titleId="role-defaults-heading"
        description="Baseline permissions granted automatically by this account's assigned role before overrides."
      >
        {roleDefaultPermissions.length === 0 ? (
          <p className="text-sm text-ink-3">
            No baseline permissions are mapped to this role in the current permission catalog.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {roleDefaultPermissions.map((perm) => (
              <span
                key={perm}
                title={permissionDescriptions.get(perm) || undefined}
                className="inline-flex items-center rounded-[var(--radius-sm)] border border-line bg-sunken px-2.5 py-1 font-mono text-xs text-ink-2"
              >
                {perm}
              </span>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
