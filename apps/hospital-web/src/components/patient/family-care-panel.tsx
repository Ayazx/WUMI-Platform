"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2Off, ShieldCheck, UserPlus, Users } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { CopyButton } from "@/components/ui/copy-button";
import {
  DependentModal,
  DEPENDENT_RELATIONSHIPS,
  DEPENDENT_RELATIONSHIP_LABELS,
  DEPENDENT_GENDER_LABELS,
  type DependentActionResult,
  type DependentGender,
  type DependentRelationship,
} from "@/components/patient/dependent-modal";

export type FamilyActionResult = {
  ok: boolean;
  error?: string;
};

/** One row of api_list_my_family_care().dependents — charts the caller is an active proxy for. */
export type FamilyDependent = {
  relationship_id: string;
  patient_id: string;
  app_id: string;
  full_name: string;
  given_name: string;
  family_name: string;
  gender: string;
  birth_date: string;
  relationship: string;
  can_manage_consents: boolean;
  status: string;
  created_at: string;
};

/** One row of api_list_my_family_care().caregivers — active proxies on the caller's own chart. */
export type FamilyCaregiver = {
  relationship_id: string;
  proxy_user_id: string;
  caregiver_name: string;
  relationship: string;
  can_manage_consents: boolean;
  adolescent_confidentiality_lock?: boolean;
  confidential_categories?: string[];
  status: string;
  created_at: string;
};

export type FamilyCarePanelProps = {
  dependents: FamilyDependent[];
  caregivers: FamilyCaregiver[];
  createDependentAction: (formData: FormData) => Promise<DependentActionResult>;
  grantProxyAction: (formData: FormData) => Promise<FamilyActionResult>;
  revokeProxyAction: (formData: FormData) => Promise<FamilyActionResult>;
  setAdolescentConfidentialityAction?: (formData: FormData) => Promise<FamilyActionResult>;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

const BUTTON_NEUTRAL =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-60";

const BUTTON_DANGER =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger transition-colors duration-150 hover:bg-hover disabled:opacity-60";

function relationshipLabel(value: string): string {
  return DEPENDENT_RELATIONSHIP_LABELS[value as DependentRelationship] ?? value;
}

function genderLabel(value: string): string {
  return DEPENDENT_GENDER_LABELS[value as DependentGender] ?? "Not recorded";
}

export function FamilyCarePanel({
  dependents,
  caregivers,
  createDependentAction,
  grantProxyAction,
  revokeProxyAction,
  setAdolescentConfidentialityAction,
}: FamilyCarePanelProps) {
  return (
    <MotionEnter>
      <div className="space-y-6">
        <DependentsSection
          dependents={dependents}
          createDependentAction={createDependentAction}
          revokeProxyAction={revokeProxyAction}
        />
        <CaregiversSection
          caregivers={caregivers}
          grantProxyAction={grantProxyAction}
          revokeProxyAction={revokeProxyAction}
          setAdolescentConfidentialityAction={setAdolescentConfidentialityAction}
        />
      </div>
    </MotionEnter>
  );
}

function DependentsSection({
  dependents,
  createDependentAction,
  revokeProxyAction,
}: {
  dependents: FamilyDependent[];
  createDependentAction: FamilyCarePanelProps["createDependentAction"];
  revokeProxyAction: FamilyCarePanelProps["revokeProxyAction"];
}) {
  return (
    <section
      aria-labelledby="family-dependents-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="h-4 w-4 text-accent-ink" aria-hidden="true" />
          <h2
            id="family-dependents-title"
            className="text-sm font-semibold text-ink"
          >
            Dependents I manage
          </h2>
        </div>
        <DependentModal createDependentAction={createDependentAction} />
      </div>

      {dependents.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">
          No dependents yet. Add a child or an elderly parent to manage their
          vaccinations and care plans from here.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {dependents.map((dep) => (
            <li key={dep.relationship_id}>
              <DependentCard
                dependent={dep}
                revokeProxyAction={revokeProxyAction}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DependentCard({
  dependent,
  revokeProxyAction,
}: {
  dependent: FamilyDependent;
  revokeProxyAction: FamilyCarePanelProps["revokeProxyAction"];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleRemove() {
    setErrorMessage(null);
    const fd = new FormData();
    fd.set("relationshipId", dependent.relationship_id);
    startTransition(async () => {
      const result = await revokeProxyAction(fd);
      if (!result.ok) {
        setErrorMessage(
          result.error ?? "Unable to remove this link. Try again.",
        );
        return;
      }
      router.refresh();
    });
  }

  return (
    <article
      aria-labelledby={`dependent-${dependent.relationship_id}-name`}
      className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            id={`dependent-${dependent.relationship_id}-name`}
            className="text-sm font-semibold text-ink"
          >
            {dependent.full_name}
          </h3>
          <span className="mt-1 inline-flex items-center rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2 py-0.5 text-[10px] font-semibold text-accent-ink">
            {relationshipLabel(dependent.relationship)}
          </span>
        </div>
        {dependent.can_manage_consents && (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2 py-0.5 text-[10px] font-semibold text-success">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Consent management enabled
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-3">App ID</span>
        <code className="rounded-[var(--radius-sm)] border border-line-strong px-2 py-1 font-mono text-xs tabular-nums text-ink">
          {dependent.app_id}
        </code>
        <CopyButton
          value={dependent.app_id}
          label={`Copy App ID for ${dependent.full_name}`}
        />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-ink-3">Birth date</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink">
            {dependent.birth_date}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3">Gender</dt>
          <dd className="mt-0.5 text-ink-2">{genderLabel(dependent.gender)}</dd>
        </div>
      </dl>

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
        >
          {errorMessage}
        </p>
      )}

      <div className="mt-4 flex justify-end border-t border-line pt-3">
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold text-danger">
            Remove dependent link
          </summary>
          <p className="mb-2 text-sm text-ink-2">
            You will lose proxy access to {dependent.full_name}.
          </p>{" "}
          <button
            type="button"
            onClick={handleRemove}
            disabled={isPending}
            aria-label={`Remove link to ${dependent.full_name}`}
            className={BUTTON_DANGER}
          >
            <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
            {isPending ? "Removing…" : "Remove link"}
          </button>
        </details>
      </div>
    </article>
  );
}

function CaregiversSection({
  caregivers,
  grantProxyAction,
  revokeProxyAction,
  setAdolescentConfidentialityAction,
}: {
  caregivers: FamilyCaregiver[];
  grantProxyAction: FamilyCarePanelProps["grantProxyAction"];
  revokeProxyAction: FamilyCarePanelProps["revokeProxyAction"];
  setAdolescentConfidentialityAction?: FamilyCarePanelProps["setAdolescentConfidentialityAction"];
}) {
  return (
    <section
      aria-labelledby="family-caregivers-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-4 w-4 text-accent-ink" aria-hidden="true" />
        <h2
          id="family-caregivers-title"
          className="text-sm font-semibold text-ink"
        >
          Trusted caregivers with access to my chart
        </h2>
      </div>

      {caregivers.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">
          No caregivers have access to your chart yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {caregivers.map((cg) => (
            <li key={cg.relationship_id}>
              <CaregiverRow
                caregiver={cg}
                revokeProxyAction={revokeProxyAction}
                setAdolescentConfidentialityAction={setAdolescentConfidentialityAction}
              />
            </li>
          ))}
        </ul>
      )}

      <InviteCaregiverForm grantProxyAction={grantProxyAction} />
    </section>
  );
}

function CaregiverRow({
  caregiver,
  revokeProxyAction,
  setAdolescentConfidentialityAction,
}: {
  caregiver: FamilyCaregiver;
  revokeProxyAction: FamilyCarePanelProps["revokeProxyAction"];
  setAdolescentConfidentialityAction?: FamilyCarePanelProps["setAdolescentConfidentialityAction"];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isConfidentialLocked = Boolean(caregiver.adolescent_confidentiality_lock);

  function handleToggleConfidentiality() {
    if (!setAdolescentConfidentialityAction) return;
    setErrorMessage(null);
    const fd = new FormData();
    fd.set("relationshipId", caregiver.relationship_id);
    fd.set("lock", isConfidentialLocked ? "false" : "true");
    fd.set("categories", "mental_health,reproductive_health");
    startTransition(async () => {
      const result = await setAdolescentConfidentialityAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to change what this caregiver can see. Try again.");
        return;
      }
      router.refresh();
    });
  }

  function handleRevoke() {
    setErrorMessage(null);
    const fd = new FormData();
    fd.set("relationshipId", caregiver.relationship_id);
    startTransition(async () => {
      const result = await revokeProxyAction(fd);
      if (!result.ok) {
        setErrorMessage(
          result.error ?? "Unable to revoke this access. Try again.",
        );
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-sunken p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            {caregiver.caregiver_name}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            {relationshipLabel(caregiver.relationship)}
            {caregiver.can_manage_consents
              ? " · Can manage consents"
              : " · View access"}
            {isConfidentialLocked
              ? " · Mental and reproductive health hidden"
              : ""}
          </p>
          {setAdolescentConfidentialityAction && (
            <button
              type="button"
              onClick={handleToggleConfidentiality}
              disabled={isPending}
              className="mt-2 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2.5 py-1 text-xs font-semibold text-ink hover:bg-hover disabled:opacity-60"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
              {isConfidentialLocked
                ? "Show mental and reproductive health again"
                : "Hide mental and reproductive health from this caregiver"}
            </button>
          )}
        </div>
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold text-danger">
            Remove caregiver access
          </summary>
          <p className="mb-2 text-sm text-ink-2">
            {caregiver.caregiver_name} will lose access to your record.
          </p>{" "}
          <button
            type="button"
            onClick={handleRevoke}
            disabled={isPending}
            aria-label={`Revoke access for ${caregiver.caregiver_name}`}
            className={BUTTON_DANGER}
          >
            <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
            {isPending ? "Revoking…" : "Revoke"}
          </button>
        </details>
      </div>
      {errorMessage && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}

function InviteCaregiverForm({
  grantProxyAction,
}: {
  grantProxyAction: FamilyCarePanelProps["grantProxyAction"];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [review, setReview] = useState(false);
  const [relationship, setRelationship] =
    useState<DependentRelationship>("caregiver");
  const [canManageConsents, setCanManageConsents] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setSuccessMessage(null);
      setErrorMessage("Enter the email address of a Wumi account to invite.");
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);

    const fd = new FormData();
    if (!review) {
      setReview(true);
      return;
    }
    fd.set("proxyEmail", trimmed);
    fd.set("relationship", relationship);
    if (canManageConsents) fd.set("canManageConsents", "on");

    startTransition(async () => {
      const result = await grantProxyAction(fd);
      if (!result.ok) {
        setErrorMessage(
          result.error ??
            "Unable to invite this caregiver. Check the email and try again.",
        );
        return;
      }
      setReview(false);
      setEmail("");
      setRelationship("caregiver");
      setCanManageConsents(false);
      // Named (D130): a bare "access granted" stayed on screen after a later revoke and read as current.
      setSuccessMessage(`Access granted to ${trimmed}. They can now view your chart.`);
      router.refresh();
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
        Give a caregiver access
      </h3>

      <form
        onSubmit={handleSubmit}
        onChange={() => setReview(false)}
        className="mt-3 space-y-3"
      >
        {errorMessage && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
          >
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p
            role="status"
            className="rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-3 py-2 text-xs font-medium text-success"
          >
            {successMessage}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="caregiver-proxy-email" className={LABEL_CLASS}>
              Caregiver&apos;s Wumi account email
            </label>
            <input
              id="caregiver-proxy-email"
              name="proxyEmail"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="caregiver-relationship" className={LABEL_CLASS}>
              Relationship
            </label>
            <select
              id="caregiver-relationship"
              name="relationship"
              value={relationship}
              onChange={(e) =>
                setRelationship(e.target.value as DependentRelationship)
              }
              className={INPUT_CLASS}
            >
              {DEPENDENT_RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {DEPENDENT_RELATIONSHIP_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <input
            id="caregiver-can-manage-consents"
            name="canManageConsents"
            type="checkbox"
            checked={canManageConsents}
            onChange={(e) => setCanManageConsents(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent-text)]"
          />
          <label
            htmlFor="caregiver-can-manage-consents"
            className="text-xs text-ink-2"
          >
            Allow this caregiver to manage consents and sharing for my chart
          </label>
        </div>

        {review && (
          <p
            role="status"
            className="rounded-[var(--radius-sm)] bg-sunken p-3 text-sm"
          >
            Confirm that {email.trim()} may view your health record
            {canManageConsents ? " and manage your consents" : ""}. Access
            starts immediately.
          </p>
        )}
        <div className="flex justify-end">
          <button type="submit" disabled={isPending} className={BUTTON_NEUTRAL}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            {isPending
              ? "Saving…"
              : review
                ? "Confirm caregiver access"
                : "Review access"}
          </button>
        </div>
      </form>
    </div>
  );
}
