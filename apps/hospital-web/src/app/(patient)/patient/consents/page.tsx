import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  XCircle,
} from "lucide-react";
import { VaultControls } from "@/components/patient/vault-controls";
import { setVisitProtection } from "./vault-actions";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatShortDate,
  formatTimestamp,
  readCachedMyConsents,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  approveConsentRequest,
  declineConsentRequest,
  grantScopedConsent,
  revokeAllConsents,
  revokeSingleConsent,
  setSharingPosture,
  updateConsentScope,
} from "./actions";

export const instant = false;

type ConsentItem = {
  id: string;
  grantee_type: string;
  grantee_label: string | null;
  grantee_detail?: string | null;
  scope: string;
  category: string | null;
  status: string;
  expires_at: string | null;
  is_provider_request?: boolean;
  created_at: string;
  access_level?: string | null;
};

type GranteeOption = {
  grantee_type: string;
  id: string;
  label: string;
  sublabel: string | null;
};

const SELECT_CLASS =
  "rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 py-1.5 text-xs text-ink focus:border-accent-ink focus:outline-none";

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none";

function activeGrantExpiry(value: unknown): string | null | undefined {
  if (value == null) return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    return undefined;
  return Date.parse(value) > Date.now() ? value : null;
}

export default async function PatientConsentsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; p?: string; n?: string; fenced_at?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let consents: ConsentItem[] = [];
  let facilities: GranteeOption[] = [];
  let hasVaultPin: boolean | null = null;
  let expiresAt: string | null | undefined;
  let vaultedCount: number | null = null;
  let visits: { id: string; period_start: string | null; class_display: string | null; status: string }[] = [];
  const protectedVisits = new Set<string>();
  let facilitiesUnavailable = false;
  let loadError: string | null = null;

  if (patient) {
    const [
      consentsRes,
      directConsentsRes,
      granteesRes,
      vaultPinRes,
      vaultItemsRes,
      grantRes,
    ] = await Promise.all([
      readCachedMyConsents(),
      supabase
        .from("consents")
        .select("id, access_level")
        .eq("patient_id", patient.id),
      supabase.rpc("api_search_consent_grantees", {
        p_query: "",
        p_grantee_type: "facility",
      }),
      supabase.rpc("api_has_vault_pin"),
      supabase
        .from("vault_items")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", patient.id),
      supabase
        .from("vault_grants")
        .select("expires_at")
        .eq("patient_id", patient.id)
        .order("expires_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (consentsRes.error) loadError = consentsRes.error.message;

    const accessLevelById = new Map<string, string>();
    if (Array.isArray(directConsentsRes.data)) {
      for (const row of directConsentsRes.data as {
        id: string;
        access_level?: string | null;
      }[]) {
        if (row.id && row.access_level) {
          accessLevelById.set(row.id, row.access_level);
        }
      }
    }

    const rawList = Array.isArray(consentsRes.data)
      ? (consentsRes.data as ConsentItem[])
      : [];
    consents = rawList.map((c) => ({
      ...c,
      access_level: accessLevelById.get(c.id) ?? c.access_level ?? null,
    }));

    if (Array.isArray(granteesRes.data)) {
      facilities = (granteesRes.data as GranteeOption[]).filter(
        (g) => g.grantee_type === "facility" && g.id,
      );
    }

    hasVaultPin =
      vaultPinRes.error || typeof vaultPinRes.data !== "boolean"
        ? null
        : vaultPinRes.data;
    facilitiesUnavailable = Boolean(granteesRes.error);
    expiresAt = grantRes.error
      ? undefined
      : activeGrantExpiry(grantRes.data?.expires_at);
    vaultedCount = vaultItemsRes.error ? null : vaultItemsRes.count;
    // Visits can be protected only while the vault is unlocked (Matrix D140).
    if (expiresAt) {
      const [visitRes, itemRes] = await Promise.all([
        supabase
          .from("encounters")
          .select("id, period_start, class_display, status")
          .eq("patient_id", patient.id)
          .order("period_start", { ascending: false })
          .limit(20),
        supabase
          .from("vault_items")
          .select("resource_id")
          .eq("patient_id", patient.id)
          .eq("resource_type", "encounter"),
      ]);
      visits = (visitRes.data ?? []) as typeof visits;
      for (const row of (itemRes.data ?? []) as { resource_id: string }[]) protectedVisits.add(row.resource_id);
    }
  }

  const pendingRequests = consents.filter((c) => c.status === "proposed");
  const activeConsents = consents.filter((c) => c.status === "active");
  const posture = patient?.record_sharing_posture ?? null;
  const targetPosture = posture === "open" ? "private" : "open";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Record sharing"
        subtitle="Choose who can see your records, which records they can see, and when their access ends."
        actions={
          <Link
            href="/patient/access-history"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink shadow-[var(--lift-sm)] hover:bg-hover"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
            <span>Who viewed my record</span>
          </Link>
        }
      />

      <div>
        {sp.err && (
          <Banner tone="warn">
            {sp.err === "pending_scope_unavailable"
              ? "The new terms could not be confirmed. The request was not approved. Review the original terms or decline the request. (pending_scope_unavailable)"
              : refusal(sp.err)}
          </Banner>
        )}
        {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}
        {sp.ok === "posture" && posture && (
          <Banner>
            Record sharing posture updated to{" "}
            {posture === "open" ? "Open sharing" : "Private by default"}.
          </Banner>
        )}
        {sp.ok === "approved" && (
          <Banner>
            Access request approved. Its current terms are listed below.
          </Banner>
        )}
        {sp.ok === "declined" && <Banner>Consent request declined.</Banner>}
        {sp.ok === "vaulted" && <Banner>Visit moved into your privacy vault.</Banner>}
        {sp.ok === "unvaulted" && <Banner>Visit taken out of your privacy vault.</Banner>}
        {sp.ok === "granted" && <Banner>Access granted. It is listed under people and clinics with access.</Banner>}
        {sp.ok === "updated" && <Banner>Access changes saved.</Banner>}
        {sp.ok === "revoked" && (
          <Banner>
            Access removed. They can no longer open your record from now on.
            {sp.fenced_at && (
              <span className="ml-2 text-xs tabular-nums">
                Removed at {formatTimestamp(sp.fenced_at)}
              </span>
            )}
          </Banner>
        )}
        {sp.ok === "revoked_all" && (
          <Banner tone="warn">
            All access removed.{" "}
            {Number(sp.n ?? 0) === 1
              ? "1 grant or pending request was closed."
              : `${Number(sp.n ?? 0)} grants and pending requests were closed.`}
          </Banner>
        )}
      </div>

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to manage your consent rules and privacy vault."
            actionHref="/patient/profile"
            actionLabel="Link my clinic record"
          />
        </SectionCard>
      ) : (
        <>
          {/* Pending Consent Requests Queue */}
          <MotionEnter delayMs={100}>
            <SectionCard
              title="Access requests"
              titleId="pending-consents-heading"
              description={loadError ? "Waiting requests are not shown right now." : `${pendingRequests.length} clinician or facility ${
                pendingRequests.length === 1 ? "request" : "requests"
              } awaiting approval.`}
              noPadding={!loadError && pendingRequests.length === 0}
            >
              {loadError ? (
                <p className="text-sm text-ink-2">
                  Requests could not be loaded. Refresh in a few minutes.
                </p>
              ) : pendingRequests.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
                  title="No pending access requests"
                  description="When a doctor or clinic requests access to your medical history, it will appear here for you to approve with exact scope and expiry or decline."
                />
              ) : (
                <ul className="divide-y divide-line">
                  {pendingRequests.map((req) => (
                    <li
                      key={req.id}
                      className="space-y-3 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {req.grantee_type === "facility" ? (
                              <Building2
                                className="h-4 w-4 text-tide"
                                aria-hidden="true"
                              />
                            ) : (
                              <UserCheck
                                className="h-4 w-4 text-accent-ink"
                                aria-hidden="true"
                              />
                            )}
                            <p className="text-sm font-semibold text-ink">
                              {req.grantee_label || "Requesting provider"}
                            </p>
                            <StatusBadge status="pending" />
                          </div>
                          {req.grantee_detail && (
                            <p className="mt-1 text-sm text-ink-2">{req.grantee_detail}</p>
                          )}
                          <p className="mt-1 font-mono text-xs text-ink-3">
                            Requested records:{" "}
                            {req.scope === "category" && req.category
                              ? `Category (${req.category})`
                              : "Whole record"}{" "}
                            · {formatTimestamp(req.created_at)}
                          </p>
                          <p className="mt-1 text-sm text-ink-2">
                            {req.access_level === "read_only"
                              ? "View only"
                              : req.access_level === "read_write"
                                ? "View and update"
                                : "Access level unavailable"}
                            {" · "}
                            {req.expires_at
                              ? "Expires " + formatShortDate(req.expires_at)
                              : req.expires_at === null
                                ? "No expiry"
                                : "Expiry unavailable"}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {(req.access_level === "read_only" ||
                            req.access_level === "read_write") &&
                            req.expires_at !== undefined && (
                              <form action={approveConsentRequest}>
                                <input
                                  type="hidden"
                                  name="consentId"
                                  value={req.id}
                                />
                                <input
                                  type="hidden"
                                  name="approval"
                                  value="requested"
                                />
                                <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm font-semibold text-ink">
                                  Approve as requested
                                </SubmitButton>
                              </form>
                            )}
                          <form action={declineConsentRequest}>
                            <input
                              type="hidden"
                              name="consentId"
                              value={req.id}
                            />
                            <SubmitButton className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/20">
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Decline</span>
                            </SubmitButton>
                          </form>
                        </div>
                      </div>

                      <form
                        action={approveConsentRequest}
                        className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken/50 p-3"
                      >
                        <input type="hidden" name="consentId" value={req.id} />
                        <label
                          className="text-xs font-medium text-ink-2"
                          htmlFor={`approve-level-${req.id}`}
                        >
                          Access level
                        </label>
                        <select
                          id={`approve-level-${req.id}`}
                          name="accessLevel"
                          defaultValue="read_only"
                          className={SELECT_CLASS}
                        >
                          <option value="read_only">View only</option>
                          <option value="read_write">View and update</option>
                        </select>
                        <label
                          className="text-xs font-medium text-ink-2"
                          htmlFor={`approve-exp-${req.id}`}
                        >
                          Expiry duration
                        </label>
                        <select
                          id={`approve-exp-${req.id}`}
                          name="expiryDays"
                          defaultValue="30"
                          className={SELECT_CLASS}
                        >
                          <option value="7">Expires in 7 days</option>
                          <option value="30">Expires in 30 days</option>
                          <option value="90">Expires in 90 days</option>
                          <option value="0">No expiry</option>
                        </select>
                        <SubmitButton className="ml-auto inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Approve with these terms</span>
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </MotionEnter>

          {/* Active Consents + Grant New Scoped Consent */}
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
            <MotionEnter delayMs={140}>
              <SectionCard
                title="People and clinics with access"
                titleId="active-consents-heading"
                description={loadError ? "Your current grants are not shown right now." : `${activeConsents.length} active ${
                  activeConsents.length === 1 ? "grant" : "grants"
                }. Adjust access level or revoke anytime.`}
                noPadding={!loadError && activeConsents.length === 0}
              >
                {loadError ? (
                  <p className="text-sm text-ink-2">
                    Current permissions could not be loaded. Refresh before you grant or revoke anything.
                  </p>
                ) : activeConsents.length === 0 ? (
                  <EmptyState
                    icon={
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    }
                    title="No active consents"
                    description="You have not granted standing access to any facility or clinician."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {activeConsents.map((consent) => (
                      <li
                        key={consent.id}
                        className="space-y-3 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ink">
                                {consent.grantee_label || "Care provider"}
                              </p>
                              <span className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2 py-0.5 font-mono text-[10px] uppercase text-ink-2">
                                {consent.grantee_type === "provider" ? "Clinician" : consent.grantee_type === "facility" ? "Facility" : consent.grantee_type}
                              </span>
                              <span className="rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-accent-ink">
                                {consent.access_level === "read_write"
                                  ? "View and update"
                                  : consent.access_level === "read_only"
                                    ? "View only"
                                    : "Access level unavailable"}
                              </span>
                            </div>
                            {consent.grantee_detail && (
                              <p className="mt-1 text-sm text-ink-2">{consent.grantee_detail}</p>
                            )}
                            <p className="mt-1 font-mono text-xs text-ink-3">
                              Scope:{" "}
                              {consent.scope === "category" && consent.category
                                ? `Category · ${consent.category}`
                                : "Whole record"}{" "}
                              ·{" "}
                              {consent.expires_at
                                ? `Expires ${formatShortDate(consent.expires_at)}`
                                : "No expiry"}
                            </p>
                          </div>

                          <form action={revokeSingleConsent}>
                            <input
                              type="hidden"
                              name="consentId"
                              value={consent.id}
                            />
                            <SubmitButton className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/20">
                              Revoke immediately
                            </SubmitButton>
                          </form>
                        </div>

                        <details>
                          <summary className="cursor-pointer py-2 text-sm font-medium text-ink">
                            Edit access
                          </summary>
                          <form
                            action={updateConsentScope}
                            className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken/40 px-3 py-2"
                          >
                            <input
                              type="hidden"
                              name="consentId"
                              value={consent.id}
                            />
                            <select
                              name="accessLevel"
                              aria-label="Update access level"
                              defaultValue={consent.access_level ?? "read_only"}
                              className={SELECT_CLASS}
                            >
                              <option value="read_only">View only</option>
                              <option value="read_write">
                                View and update
                              </option>
                            </select>
                            <select
                              name="expiryDays"
                              aria-label="Update expiry"
                              defaultValue=""
                              className={SELECT_CLASS}
                            >
                              <option value="">Keep current expiry</option>
                              <option value="7">Set 7 days</option>
                              <option value="30">Set 30 days</option>
                              <option value="90">Set 90 days</option>
                              <option value="clear">Remove expiry</option>
                            </select>
                            <SubmitButton className="ml-auto rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink hover:bg-hover">
                              Save access changes
                            </SubmitButton>
                          </form>
                        </details>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </MotionEnter>

            <div className="space-y-6">
              {/* Grant Scoped Consent to a Facility */}
              <MotionEnter delayMs={180}>
                <SectionCard
                  title="Share with a clinic"
                  titleId="grant-consent-heading"
                  description="Choose a clinic and the records you want to share."
                >
                  {facilitiesUnavailable ? (
                    <Banner tone="warn">
                      Available clinics could not be loaded.
                    </Banner>
                  ) : facilities.length === 0 ? (
                    <p className="text-xs text-ink-3">
                      No participating facilities available to grant at this
                      time.
                    </p>
                  ) : (
                    <form action={grantScopedConsent} className="space-y-3">
                      <input
                        type="hidden"
                        name="patientId"
                        value={patient.id}
                      />
                      <div>
                        <label
                          htmlFor="grantFacility"
                          className="mb-1 block text-xs font-medium text-ink-2"
                        >
                          Facility
                        </label>
                        <select
                          id="grantFacility"
                          name="granteeFacilityId"
                          required
                          className={INPUT_CLASS}
                        >
                          {facilities.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                              {f.sublabel ? ` (${f.sublabel})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="grantScope"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Scope
                          </label>
                          <select
                            id="grantScope"
                            name="scope"
                            defaultValue="whole"
                            className={INPUT_CLASS}
                          >
                            <option value="whole">Whole record</option>
                            <option value="category">Single category</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="grantCategory"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Category (if scoped)
                          </label>
                          <select
                            id="grantCategory"
                            name="category"
                            defaultValue="labs"
                            className={INPUT_CLASS}
                          >
                            <option value="labs">Labs</option>
                            <option value="prescriptions">Prescriptions</option>
                            <option value="encounters">Encounters</option>
                            <option value="imaging">Imaging</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="grantAccessLevel"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Access level
                          </label>
                          <select
                            id="grantAccessLevel"
                            name="accessLevel"
                            defaultValue="read_only"
                            className={INPUT_CLASS}
                          >
                            <option value="read_only">View only</option>
                            <option value="read_write">View and update</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="grantExpiry"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Expiry
                          </label>
                          <select
                            id="grantExpiry"
                            name="expiryDays"
                            defaultValue="30"
                            className={INPUT_CLASS}
                          >
                            <option value="7">7 days</option>
                            <option value="30">30 days</option>
                            <option value="90">90 days</option>
                            <option value="0">No expiry</option>
                          </select>
                        </div>
                      </div>
                      <SubmitButton className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                        Grant consent
                      </SubmitButton>
                    </form>
                  )}
                </SectionCard>
              </MotionEnter>

              {/* Emergency Revoke All */}
              <MotionEnter delayMs={220}>
                <section
                  aria-labelledby="emergency-revoke-heading"
                  className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-surface/60 p-5 shadow-[var(--lift-sm)]"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert
                      className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <h2
                        id="emergency-revoke-heading"
                        className="text-sm font-semibold text-danger"
                      >
                        Revoke all access grants
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-ink-2">
                        Immediately revokes every active facility and clinician
                        grant and declines all pending requests in a single
                        audited action.
                      </p>
                      <details className="mt-3">
                        <summary className="cursor-pointer py-2 text-sm font-medium text-danger">
                          Review and revoke all access grants
                        </summary>
                        <form
                          action={revokeAllConsents}
                          className="mt-3 space-y-2.5"
                        >
                          <input
                            type="hidden"
                            name="patientId"
                            value={patient.id}
                          />
                          <input
                            type="text"
                            name="reason"
                            aria-label="Reason for revoking all consents"
                            placeholder="Optional reason (recorded in audit log)"
                            className="w-full rounded-[var(--radius-sm)] border border-danger/35 bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-4"
                          />
                          <SubmitButton
                            disabled={
                              activeConsents.length === 0 &&
                              pendingRequests.length === 0
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/50 bg-danger-surface px-3.5 py-2 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
                          >
                            <AlertTriangle
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Confirm revocation</span>
                          </SubmitButton>
                        </form>
                      </details>
                    </div>
                  </div>
                </section>
              </MotionEnter>
            </div>
          </div>
          {/* Global Record Sharing Posture + Privacy Vault Status */}
          <div className="grid gap-6 lg:grid-cols-2">
            <MotionEnter>
              <SectionCard
                title="Sharing settings"
                titleId="posture-heading"
                description="Confirm your password when you change how your record is shared."
              >
                {!posture ? <p className="text-sm text-ink-2">Your current sharing setting could not be loaded. Refresh to check it before making a change.</p> : <>
                <div className="mb-4 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {posture === "open" ? (
                      <Unlock
                        className="h-4 w-4 text-warn"
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock
                        className="h-4 w-4 text-success"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {posture === "open"
                          ? "Open sharing"
                          : "Private by default"}
                      </p>
                      <p className="text-xs text-ink-3">
                        {posture === "open"
                          ? "Treating clinicians across Wumi can view prior non-vaulted records during an active visit."
                          : "Only explicitly consented facilities or providers can read your history."}
                      </p>
                    </div>
                  </div>
                </div>

                <form action={setSharingPosture} className="space-y-3">
                  <input type="hidden" name="posture" value={targetPosture} />
                  <div>
                    <label
                      htmlFor="postureStepupPassword"
                      className="mb-1.5 block text-xs font-medium text-ink-2"
                    >
                      Confirm account password to switch to{" "}
                      <span className="font-semibold text-ink">
                        {targetPosture === "open" ? "Open" : "Private"}
                      </span>
                    </label>
                    <PasswordInput
                      id="postureStepupPassword"
                      name="stepupPassword"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your Wumi password"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="flex justify-end">
                    <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover">
                      {targetPosture === "open"
                        ? "Switch to Open sharing"
                        : "Switch to Private vault"}
                    </SubmitButton>
                  </div>
                </form>
                </>}
              </SectionCard>
            </MotionEnter>

            <MotionEnter delayMs={60}>
              <SectionCard
                title="Privacy vault"
                titleId="vault-heading"
                description="Manage the PIN and temporary access window for your protected records."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/50 p-3.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Vault PIN status
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink">
                        {hasVaultPin === null ? (
                          "Unavailable"
                        ) : hasVaultPin ? (
                          <>
                            <Lock
                              className="h-4 w-4 text-success"
                              aria-hidden="true"
                            />
                            <span>PIN configured</span>
                          </>
                        ) : (
                          <>
                            <Unlock
                              className="h-4 w-4 text-ink-3"
                              aria-hidden="true"
                            />
                            <span>Not configured</span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/50 p-3.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Protected items
                      </p>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
                        {vaultedCount ?? "Unavailable"}
                      </p>
                    </div>
                  </div>
                  <VaultControls hasPin={hasVaultPin} expiresAt={expiresAt} />
                  {expiresAt && (
                    <div className="space-y-2 border-t border-line pt-4">
                      <h3 className="text-sm font-semibold text-ink">Protect a visit</h3>
                      <p className="text-xs text-ink-3">
                        A protected visit stays hidden from clinicians until you unlock your vault.
                      </p>
                      {visits.length === 0 ? (
                        <p className="text-sm text-ink-2">You have no visits to protect yet.</p>
                      ) : (
                        <ul className="divide-y divide-line rounded-[var(--radius-sm)] border border-line">
                          {visits.map((v) => {
                            const isProtected = protectedVisits.has(v.id);
                            return (
                              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                                <span className="min-w-0 text-sm text-ink">
                                  {v.class_display || "Visit"} · {v.period_start ? formatTimestamp(v.period_start) : "date not recorded"}
                                  {isProtected && <span className="ml-2 text-xs font-semibold text-success">Protected</span>}
                                </span>
                                <form action={setVisitProtection}>
                                  <input type="hidden" name="visitId" value={v.id} />
                                  <input type="hidden" name="protect" value={isProtected ? "0" : "1"} />
                                  <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-sunken">
                                    {isProtected ? "Remove from vault" : "Move into vault"}
                                  </SubmitButton>
                                </form>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </SectionCard>
            </MotionEnter>
          </div>
        </>
      )}
    </div>
  );
}
