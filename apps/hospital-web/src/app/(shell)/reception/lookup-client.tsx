"use client";

import { formatDay } from "@/lib/clinic-time";
import styles from "@/components/ui/desk-table.module.css";
import Link from "next/link";
import { startTransition, useActionState, useRef } from "react";
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Search,
  SearchX,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { ReceptionCheckIn } from "../queue/appointment-context";
import { QrCardScanner } from "@/components/qr-card-scanner";
import { CopyButton } from "@/components/ui/copy-button";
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
  facilityId: null,
  appointments: {},
  appointmentsUnavailable: false,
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
  const inputRef = useRef<HTMLInputElement | null>(null);

  function handleScannedToken(token: string) {
    if (inputRef.current) inputRef.current.value = "";
    const fd = new FormData();
    fd.set("q", token);
    startTransition(() => {
      formAction(fd);
    });
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Find by national ID, App ID, or health card"
        description="Enter a 13-digit CNIC or a Wumi App ID, or scan the patient’s health card."
      >
        <form action={formAction} className="flex max-w-3xl flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-60">
            <label
              htmlFor="q"
              className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"
            >
              National ID (CNIC) or Wumi App ID
            </label>
            <input
              ref={inputRef}
              id="q"
              name="q"
              placeholder="CNIC or WMH- App ID"
              autoComplete="off"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink"
            />
          </div>
          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Find patient</span>
          </SubmitButton>
          <QrCardScanner buttonLabel="Scan patient card" onTokenDetected={handleScannedToken} />
        </form>
      </SectionCard>

      <div aria-live="polite">
        {state.code && <Banner tone="warn">{refusal(state.code)}</Banner>}

        {!state.code && state.rows.length > 0 && (
          <SectionCard
            title={`Matching records · ${state.rows.length}`}
            description="Select the patient’s name to open their chart, subject to your access."
            noPadding
          >
            <div className="overflow-x-auto" role="region" aria-label="Patient matches" tabIndex={0}>
              <table aria-label="Matching patients" role="table" className={`${styles.table} w-full text-left text-sm`}>
                <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                  <tr role="row">
                    {["App ID", "Name", "Sex", "Birth year", "CNIC", "Account", "Identity", "Actions"].map(
                      (h, i) => (
                        <th scope="col" role="columnheader" key={i} className="whitespace-nowrap px-4 py-2.5 font-medium">
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody role="rowgroup" className="divide-y divide-line">
                  {state.rows.map((r) => {
                    const v = state.verifications[r.patient_id];
                    return (
                      <tr role="row"
                        key={r.patient_id}
                        className="align-top transition-colors hover:bg-hover/50"
                      >
                        <td role="cell" data-label="App ID" className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                          {r.app_id ? (
                            <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-sunken/70 px-2 py-0.5">
                              <span className="font-semibold text-ink">{r.app_id}</span>
                              <CopyButton value={r.app_id} label={`Copy App ID ${r.app_id}`} />
                            </div>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                        <td role="cell" data-label="Name" className="whitespace-nowrap px-4 py-3 font-medium">
                          <Link
                            href={`/patients/${r.patient_id}`}
                            className="text-ink underline-offset-2 hover:text-accent-ink hover:underline"
                          >
                            {nameOf(r)}
                          </Link>
                        </td>
                        <td role="cell" data-label="Sex" className="whitespace-nowrap px-4 py-3 text-ink-2">
                          {titleCase(r.gender) ?? "—"}
                        </td>
                        <td role="cell" data-label="Birth year" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-2">
                          {r.birth_year ?? "—"}
                        </td>
                        <td role="cell" data-label="CNIC" className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-2">
                          {r.cnic_masked ?? state.maskHint ?? "—"}
                        </td>
                        <td role="cell" data-label="Account" className="whitespace-nowrap px-4 py-3">
                          {["claimed", "active", "already_active"].includes(r.claim_state ?? "") ? (
                            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-success-surface px-2 py-1 text-xs font-medium text-success">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> App active
                            </span>
                          ) : r.claim_state === "unclaimed" ? (
                            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-warn-surface px-2 py-1 text-xs font-medium text-warn">
                              <Clock className="h-3 w-3" aria-hidden="true" /> App not claimed
                            </span>
                          ) : <span className="text-sm text-ink-3">Unknown</span>}
                        </td>
                        <td role="cell" data-wide="true" data-label="Identity" className="px-4 py-3">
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
                                  ? `Verified by ${v.provider_code ?? "unknown provider"}${v.verified_at ? ` on ${formatDay(v.verified_at)}` : ""}`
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
                        <td role="cell" data-wide="true" data-label="Actions" className="px-4 py-3">
                          {organizationId && state.facilityId === organizationId && state.rows.length === 1 && (
                            <div className="mb-2 space-y-2 text-xs">
                              {state.appointmentsUnavailable ? (
                                <p className="text-warn">Today’s appointments could not be checked. Open the waiting room or try again.</p>
                              ) : (state.appointments[r.patient_id] ?? []).length ? (
                                <ul aria-label="Today’s appointments" className="space-y-2">
                                  {(state.appointments[r.patient_id] ?? []).map((visit) => (
                                    <li key={visit.id} className="rounded-[var(--radius-sm)] border border-line p-2">
                                      <p className="font-medium text-ink">
                                        {visit.start_time_local?.slice(11, 16) ?? "Time unavailable"} · {visit.practitioner_label || "Clinician"}
                                      </p>
                                      {visit.status === "arrived" ? (
                                        <p className="text-ink-2">Already in the waiting room</p>
                                      ) : (
                                        <ReceptionCheckIn back="/reception" context={{
                                          appointmentId: visit.id, patientId: r.patient_id, facilityId: organizationId,
                                        }} />
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              ) : <p className="text-ink-2">No booked appointments here today.</p>}
                            </div>
                          )}
                          {state.rows.length > 1 && (
                            <p className="mb-2 text-xs text-warn">Verify the match with another approved identifier before check-in.</p>
                          )}
                          <Link
                            href={r.app_id ? `/schedule?q=${encodeURIComponent(r.app_id)}` : "/schedule"}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                          >
                            <CalendarPlus className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                            <span>Open appointments</span>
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
              title="No matching patient found."
              description="Check the digits or scan the health card again before registering a new patient."
              actionHref="/reception/register"
              actionLabel="Register new patient"
            />
          </SectionCard>
        )}

      </div>
    </div>
  );
}
