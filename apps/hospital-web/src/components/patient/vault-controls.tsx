"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  managePatientVault,
  type VaultActionResult,
} from "@/app/(patient)/patient/consents/vault-actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatTimestamp } from "@/lib/clinic-time";
import { PasswordInput } from "@/components/ui/password-input";

type Mode = "create" | "change" | "recover" | "unlock" | "lock";
const field =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
const buttons: Record<Mode, string> = {
  create: "Set vault PIN",
  change: "Change vault PIN",
  recover: "Reset vault PIN",
  unlock: "Unlock for five minutes",
  lock: "Lock vault now",
};

function PinField({
  id,
  name,
  label,
}: {
  id: string;
  name: string;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <PasswordInput
        id={id}
        name={name}
        autoComplete="off"
        inputMode="numeric"
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        required
        className={field}
      />
    </div>
  );
}

function VaultForm({ mode }: { mode: Mode }) {
  const [result, action, pending] = useActionState<
    VaultActionResult | null,
    FormData
  >(managePatientVault, null);
  const update = mode === "change" || mode === "recover" || mode === "create";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="intent" value={mode} />
      {mode === "change" && (
        <PinField
          id="vault-current-pin"
          name="currentPin"
          label="Current vault PIN"
        />
      )}
      {mode === "recover" && (
        <div className="space-y-1">
          <label
            htmlFor="vault-recovery-password"
            className="block text-sm font-medium text-ink"
          >
            Current account password
          </label>
          <PasswordInput
            id="vault-recovery-password"
            name="password"
            autoComplete="current-password"
            required
            className={field}
          />
        </div>
      )}
      {mode !== "lock" && (
        <PinField
          id={mode + "-vault-pin"}
          name="pin"
          label={update ? "New six-digit vault PIN" : "Six-digit vault PIN"}
        />
      )}
      {update && (
        <PinField
          id={mode + "-vault-confirm"}
          name="confirmPin"
          label="Confirm new PIN"
        />
      )}
      <SubmitButton
        disabled={pending}
        className="rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg disabled:opacity-60"
      >
        {pending ? "Saving…" : buttons[mode]}
      </SubmitButton>
      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className={result.ok ? "text-sm text-success" : "text-sm text-danger"}
        >
          {result.message}
        </p>
      )}
    </form>
  );
}

export function VaultControls({
  hasPin,
  expiresAt,
}: {
  hasPin: boolean | null;
  expiresAt: string | null | undefined;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!expiresAt) return;
    const ms = Date.parse(expiresAt) - Date.now();
    const timer = window.setTimeout(
      () => router.refresh(),
      Math.max(0, ms) + 250,
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt, router]);
  return (
    <div className="space-y-4 border-t border-line pt-4 print:hidden">
      {expiresAt === undefined ? (
        <div className="space-y-2">
          <p role="status" className="text-sm text-ink-2">
            Vault lock status is unavailable. You can still end any active
            unlock.
          </p>
          <VaultForm mode="lock" />
        </div>
      ) : expiresAt ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-ink">
            Vault unlocked until{" "}
            <time dateTime={expiresAt}>
              {formatTimestamp(expiresAt)}
            </time>
            .
          </p>
          <Link
            href="/patient/records"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink underline"
          >
            View my records
          </Link>
          <VaultForm mode="lock" />
        </div>
      ) : hasPin === true ? (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">
            Your vault is locked. Unlocking makes protected items available to
            already-authorized readers for five minutes. You can lock it again
            at any time.
          </p>
          <VaultForm mode="unlock" />
        </div>
      ) : null}
      {hasPin === false ? (
        <VaultForm mode="create" />
      ) : hasPin === true ? (
        <>
          <details>
            <summary className="cursor-pointer py-2 text-sm font-medium text-ink">
              Change my PIN
            </summary>
            <VaultForm mode="change" />
          </details>
          <details>
            <summary className="cursor-pointer py-2 text-sm font-medium text-ink">
              I forgot my PIN
            </summary>
            <VaultForm mode="recover" />
          </details>
        </>
      ) : (
        <p className="text-sm text-ink-2">
          Refresh to check your PIN setup status.
        </p>
      )}
    </div>
  );
}
