"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Banner } from "@/components/ui/banner";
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

  return (
    <>
      <form action={formAction} className="flex max-w-2xl flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label htmlFor="q" className="mb-1 block text-xs uppercase tracking-wide text-ink-4">
            CNIC or card
          </label>
          <input
            id="q"
            name="q"
            autoFocus
            placeholder="33300-1234567-8"
            inputMode="numeric"
            autoComplete="off"
            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink placeholder:text-ink-4"
          />
        </div>
        <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover">
          Search
        </SubmitButton>
      </form>

      <div className="mt-6 max-w-4xl" aria-live="polite">
        {state.code && <Banner tone="warn">{refusal(state.code)}</Banner>}

        {!state.code && state.rows.length > 0 && (
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
                <tr>
                  {["App id", "Name", "Sex", "Born", "CNIC", "App status", "Identity", ""].map(
                    (h, i) => (
                      <th key={i} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {state.rows.map((r) => {
                  const v = state.verifications[r.patient_id];
                  return (
                    <tr key={r.patient_id} className="border-t border-line align-top">
                      <td className="px-3 py-2 font-mono text-xs">
                        <Link
                          href={`/patients/${r.patient_id}`}
                          className="text-accent-ink underline-offset-2 hover:underline"
                        >
                          {r.app_id ?? "—"}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/patients/${r.patient_id}`}
                          className="text-ink underline-offset-2 hover:underline"
                        >
                          {nameOf(r)}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-ink-2">{titleCase(r.gender) ?? "—"}</td>
                      <td className="px-3 py-2 tabular-nums text-ink-2">{r.birth_year ?? "—"}</td>
                      <td className="px-3 py-2 font-mono text-xs text-ink-2">
                        {r.cnic_masked ?? state.maskHint ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            r.claim_state === "unclaimed"
                              ? "border-warn/40 bg-warn-surface text-warn"
                              : "border-success/40 bg-success-surface text-success"
                          }`}
                        >
                          {r.claim_state === "unclaimed" ? "App not claimed" : "App active"}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {!v ? (
                          <span className="rounded border border-line-strong px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-3">
                            Not checked
                          </span>
                        ) : (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              v.status === "verified"
                                ? "border-success/40 bg-success-surface text-success"
                                : v.status === "pending"
                                  ? "border-warn/40 bg-warn-surface text-warn"
                                  : "border-danger/40 bg-danger-surface text-danger"
                            }`}
                          >
                            {v.status === "verified"
                              ? `Verified by ${v.provider_code ?? "unknown provider"}${v.verified_at ? ` on ${v.verified_at.slice(0, 10)}` : ""}`
                              : v.status === "pending"
                                ? `Pending — ${v.service_code ?? "provider"} has not answered`
                                : `${v.status} — ${v.provider_code ?? "unknown provider"}`}
                          </span>
                        )}
                        {organizationId && usableService && v?.status !== "verified" && (
                          <form action={verifyIdentity} className="mt-1">
                            <input type="hidden" name="patientId" value={r.patient_id} />
                            <input type="hidden" name="serviceCode" value={usableService.service_code} />
                            <input type="hidden" name="back" value="/reception" />
                            <SubmitButton className="text-xs text-accent-ink underline underline-offset-2">
                              Verify CNIC ({usableService.provider_name})
                            </SubmitButton>
                          </form>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href="/schedule"
                          className="text-xs text-ink-3 underline-offset-2 hover:underline"
                        >
                          Book a visit →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!state.code && state.searched && state.rows.length === 0 && (
          <div className="rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface/40 p-5">
            <p className="text-sm font-semibold text-warn">No patient matches that number.</p>
            <p className="mt-1 max-w-prose text-sm text-ink-2">
              Nothing came back for this search. That is not the same as the patient not being
              registered — check the digits, or scan the card again.
            </p>
          </div>
        )}

        {!state.code && !state.searched && (
          <p className="rounded-[var(--radius-md)] border border-dashed border-line p-5 text-sm text-ink-4">
            No patient loaded. Matches appear here after a search.
          </p>
        )}
      </div>
    </>
  );
}
