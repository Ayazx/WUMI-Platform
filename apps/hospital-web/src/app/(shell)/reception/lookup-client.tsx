"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ScanLine,
  Search,
  SearchX,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { QrCardScanner } from "@/components/qr-card-scanner";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  lookupReceptionPatient,
  verifyIdentity,
  type ReceptionLookupState,
  type ReceptionRow,
} from "./actions";

const initialState: ReceptionLookupState = {
  searched: false,
  rows: [],
  code: null,
  maskHint: null,
  verifications: {},
};

const titleCase = (s: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : null;

const nameOf = (r: ReceptionRow) =>
  [r.given_name, r.family_name].filter(Boolean).join(" ") || "Unnamed patient";

export function ReceptionLookup({
  organizationId,
  usableService,
}: {
  organizationId: string | null;
  usableService: { service_code: string; provider_name: string } | null;
}) {
  const [state, formAction] = useActionState(lookupReceptionPatient, initialState);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function handleScannedToken(token: string) {
    if (inputRef.current) {
      inputRef.current.value = token;
    }
    const fd = new FormData();
    fd.set("q", token);
    startTransition(() => {
      formAction(fd);
    });
  }

  async function copyAppId(appId: string) {
    try {
      await navigator.clipboard.writeText(appId);
      setCopiedId(appId);
      setTimeout(() => {
        setCopiedId((current) => (current === appId ? null : current));
      }, 2000);
    } catch {
      // Clipboard unavailable in insecure contexts; fail silently.
    }
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Search registry"
        description="Enter a 13-digit CNIC (with or without dashes) or scan a patient QR health card."
      >
        <form action={formAction} className="flex max-w-3xl flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-60">
            <label
              htmlFor="q"
              className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"
            >
              CNIC or card
            </label>
            <input
              ref={inputRef}
              id="q"
              name="q"
              autoFocus
              placeholder="33300-1234567-8"
              inputMode="numeric"
              autoComplete="off"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink"
            />
          </div>
          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Search</span>
          </SubmitButton>
          <QrCardScanner onTokenDetected={handleScannedToken} />
        </form>
      </SectionCard>

      <div aria-live="polite">
        {state.code && <Banner tone="warn">{refusal(state.code)}</Banner>}

        {!state.code && state.rows.length > 0 && (
          <SectionCard
            title={`Matching records · ${state.rows.length}`}
            description="Identity summary only. Select a patient to open their authorized workspace or book a visit."
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                  <tr>
                    {["App id", "Name", "Sex", "Born", "CNIC", "App status", "Identity", ""].map(
                      (h, i) => (
                        <th key={i} className="whitespace-nowrap px-4 py-2.5 font-medium">
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {state.rows.map((r) => {
                    const v = state.verifications[r.patient_id];
                    return (
                      <tr
                        key={r.patient_id}
                        className="align-top transition-colors hover:bg-hover/50"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                          {r.app_id ? (
                            <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-sunken/70 px-2 py-0.5">
                              <Link
                                href={`/patients/${r.patient_id}`}
                                className="font-semibold text-accent-ink underline-offset-2 hover:underline"
                              >
                                {r.app_id}
                              </Link>
                              <button
                                type="button"
                                onClick={() => copyAppId(r.app_id!)}
                                aria-label={`Copy App ID ${r.app_id}`}
                                title={copiedId === r.app_id ? "Copied" : "Copy App ID"}
                                className="inline-flex items-center rounded-[var(--radius-sm)] p-0.5 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                              >
                                {copiedId === r.app_id ? (
                                  <Check className="h-3 w-3 text-success" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <Link
                              href={`/patients/${r.patient_id}`}
                              className="font-medium text-accent-ink underline-offset-2 hover:underline"
                            >
                              —
                            </Link>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium">
                          <Link
                            href={`/patients/${r.patient_id}`}
                            className="text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                          >
                            {nameOf(r)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {titleCase(r.gender) ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-2">
                          {r.birth_year ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-2">
                          {r.cnic_masked ?? state.maskHint ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                              r.claim_state === "unclaimed"
                                ? "border-warn/35 bg-warn-surface text-warn"
                                : "border-success/35 bg-success-surface text-success"
                            }`}
                          >
                            {r.claim_state === "unclaimed" ? (
                              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            {r.claim_state === "unclaimed" ? "App not claimed" : "App active"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1.5">
                            {!v ? (
                              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                                <Shield className="h-3 w-3 shrink-0" aria-hidden="true" />
                                Not checked
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                                  v.status === "verified"
                                    ? "border-success/35 bg-success-surface text-success"
                                    : v.status === "pending"
                                      ? "border-warn/35 bg-warn-surface text-warn"
                                      : "border-danger/35 bg-danger-surface text-danger"
                                }`}
                              >
                                {v.status === "verified" ? (
                                  <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                                ) : v.status === "pending" ? (
                                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                                )}
                                {v.status === "verified"
                                  ? `Verified by ${v.provider_code ?? "unknown provider"}${v.verified_at ? ` on ${v.verified_at.slice(0, 10)}` : ""}`
                                  : v.status === "pending"
                                    ? `Pending — ${v.service_code ?? "provider"} has not answered`
                                    : `${v.status} — ${v.provider_code ?? "unknown provider"}`}
                              </span>
                            )}
                            {organizationId && usableService && v?.status !== "verified" && (
                              <form action={verifyIdentity}>
                                <input type="hidden" name="patientId" value={r.patient_id} />
                                <input
                                  type="hidden"
                                  name="serviceCode"
                                  value={usableService.service_code}
                                />
                                <input type="hidden" name="back" value="/reception" />
                                <SubmitButton className="text-xs font-medium text-accent-ink underline underline-offset-2 hover:text-ink">
                                  Verify CNIC ({usableService.provider_name})
                                </SubmitButton>
                              </form>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <Link
                            href="/schedule"
                            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                          >
                            <CalendarPlus className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                            <span>Book a visit →</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}

        {!state.code && state.searched && state.rows.length === 0 && (
          <SectionCard>
            <EmptyState
              icon={<SearchX className="h-5 w-5 text-warn" aria-hidden="true" />}
              title="No patient matches that number."
              description="Nothing came back for this search. That is not the same as the patient not being registered — check the digits, or scan the card again."
              actionHref="/reception/register"
              actionLabel="Register new patient"
            />
          </SectionCard>
        )}

        {!state.code && !state.searched && (
          <SectionCard>
            <EmptyState
              icon={<ScanLine className="h-5 w-5" aria-hidden="true" />}
              title="No patient loaded."
              description="Matches appear here after a search. Scan a QR health card or type a 13-digit CNIC above."
            />
          </SectionCard>
        )}
      </div>
    </div>
  );
}
