import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { verifyIdentity } from "./actions";

export const instant = false;

type Row = {
  patient_id: string;
  app_id: string | null;
  given_name: string | null;
  family_name: string | null;
  gender: string | null;
  birth_year: number | null;
  cnic_masked: string | null;
  claim_state: string | null;
};

/** What api_lookup_patient (the clinical door) answers — kept for the roles that hold it. */
type ClinicalPatient = {
  found?: boolean;
  patient_id?: string;
  app_id?: string;
  given_name?: string | null;
  family_name?: string | null;
  gender?: string | null;
  birth_date?: string | null;
  claim_state?: string | null;
};

const titleCase = (s: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : null;

const nameOf = (r: Row) =>
  [r.given_name, r.family_name].filter(Boolean).join(" ") || "Unnamed patient";

export default async function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  // A 13-digit value is a CNIC; anything else is a scanned card's opaque token.
  const digits = q.replace(/\D/g, "");
  const args = {
    p_cnic: digits.length === 13 ? digits : null,
    p_card_token: digits.length === 13 ? null : q,
  };

  const supabase = await createServerSupabase();

  let rows: Row[] = [];
  let code: string | null = null;

  if (q) {
    // The small door first: demographics only, gated on identity.lookup, which the desk holds.
    const { data, error } = await supabase.rpc(
      "api_lookup_patient_demographics",
      args,
    );

    if (!error) {
      rows = (data ?? []) as Row[];
    } else if (error.message === "not_authorized") {
      // Clinicians hold encounter.write, not identity.lookup. Falling back to the clinical
      // lookup keeps the door they already had — the database decides, not the screen.
      const clinical = await supabase.rpc("api_lookup_patient", args);
      if (clinical.error) {
        code = clinical.error.message;
      } else {
        const p = (clinical.data ?? {}) as ClinicalPatient;
        if (p.found && p.patient_id) {
          rows = [
            {
              patient_id: p.patient_id,
              app_id: p.app_id ?? null,
              given_name: p.given_name ?? null,
              family_name: p.family_name ?? null,
              gender: p.gender ?? null,
              birth_year: p.birth_date ? Number(p.birth_date.slice(0, 4)) : null,
              cnic_masked: null,
              claim_state: p.claim_state ?? null,
            },
          ];
        }
      }
    } else {
      code = error.message;
    }
  }

  const maskFor = (r: Row) =>
    r.cnic_masked ??
    (digits.length === 13 ? `****-${digits.slice(-4)}` : q ? `Card ${q.slice(0, 4)}…` : "—");

  // Identity verification (G-77). What the desk may offer is whatever the database says is configured:
  // the local mock is enabled, NADRA is disabled, and the screen must not pretend otherwise.
  const { data: facilityRows } = await supabase.from("facilities").select("id").limit(1);
  const organizationId = (facilityRows?.[0] as { id?: string } | undefined)?.id ?? null;

  const { data: serviceRows } = organizationId
    ? await supabase.rpc("api_list_identity_services", { p_organization_id: organizationId })
    : { data: [] as unknown[] };
  const services = (serviceRows ?? []) as {
    service_code: string;
    provider_name: string;
    usable: boolean;
  }[];
  const usableService = services.find((s) => s.usable) ?? null;

  const verifications: Record<string, { status: string; verified_at: string | null; service_code: string | null; provider_code: string | null }> = {};
  if (organizationId && rows.length > 0) {
    const answers = await Promise.all(
      rows.map((r) =>
        supabase
          .rpc("api_list_identity_verifications", {
            p_organization_id: organizationId,
            p_patient_id: r.patient_id,
          })
          .then(({ data }) => ({ id: r.patient_id, data })),
      ),
    );
    for (const a of answers) {
      const list = (a.data ?? []) as { status: string; verified_at: string | null; service_code: string | null; provider_code: string | null }[];
      if (list.length > 0) verifications[a.id] = list[0];
    }
  }

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <h1 className="text-2xl font-semibold">Patient lookup</h1>
      <p className="mt-1 mb-6 max-w-2xl text-sm text-ink-3">
        Scan a health card, or type the 13 digits of a CNIC. This desk shows who the patient is —
        name, sex, year of birth and whether their app is active. It never shows the chart.
      </p>

      <form method="get" className="flex max-w-2xl flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label htmlFor="q" className="mb-1 block text-xs uppercase tracking-wide text-ink-4">
            CNIC or card
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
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
        {code && <Banner tone="warn">{refusal(code)}</Banner>}

        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {sp.ok === "pending" &&
          Object.values(verifications).some((v) => v.status === "pending") && (
            <Banner tone="warn">
              Sent to {usableService?.provider_name ?? "the provider"}. It has not answered yet — this
              deployment has no adapter that calls back automatically, so the record stays pending
              until a result is recorded.
            </Banner>
          )}
        {/*
          `ok` is never evidence. An earlier version printed "verified" and "the provider answered"
          straight from the URL, so anyone could craft a link that claimed an event that did not exist.
          A verdict is only ever read from api_list_identity_verifications and shown in the badge.
        */}

        {!code && rows.length > 0 && (
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
                <tr>
                  {["App id", "Name", "Sex", "Born", "CNIC", "App status", "Identity", ""].map((h, i) => (
                    <th key={i} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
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
                    <td className="px-3 py-2 font-mono text-xs text-ink-2">{maskFor(r)}</td>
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
                      {(() => {
                        const v = verifications[r.patient_id];
                        if (!v) {
                          return (
                            <span className="rounded border border-line-strong px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-3">
                              Not checked
                            </span>
                          );
                        }
                        const tone =
                          v.status === "verified"
                            ? "border-success/40 bg-success-surface text-success"
                            : v.status === "pending"
                              ? "border-warn/40 bg-warn-surface text-warn"
                              : "border-danger/40 bg-danger-surface text-danger";
                        return (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tone}`}
                          >
                            {v.status === "verified"
                              ? `Verified by ${v.provider_code ?? "unknown provider"}${v.verified_at ? ` on ${v.verified_at.slice(0, 10)}` : ""}`
                              : v.status === "pending"
                                ? `Pending — ${v.service_code ?? "provider"} has not answered`
                                : `${v.status} — ${v.provider_code ?? "unknown provider"}`}
                          </span>
                        );
                      })()}
                      {organizationId && usableService && verifications[r.patient_id]?.status !== "verified" && (
                        <form action={verifyIdentity} className="mt-1">
                          <input type="hidden" name="organizationId" value={organizationId} />
                          <input type="hidden" name="patientId" value={r.patient_id} />
                          <input type="hidden" name="serviceCode" value={usableService.service_code} />
                          <input type="hidden" name="back" value={`/reception?q=${encodeURIComponent(q)}`} />
                          <button
                            type="submit"
                            className="text-xs text-accent-ink underline underline-offset-2"
                          >
                            Verify CNIC ({usableService.provider_name})
                          </button>
                        </form>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/schedule?q=${encodeURIComponent(q)}`}
                        className="text-xs text-ink-3 underline-offset-2 hover:underline"
                      >
                        Book a visit →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* No row is not proof of absence: a mistyped digit looks exactly like a stranger. */}
        {!code && q !== "" && rows.length === 0 && (
          <div className="rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface/40 p-5">
            <p className="text-sm font-semibold text-warn">No patient matches that number.</p>
            <p className="mt-1 max-w-prose text-sm text-ink-2">
              Nothing came back for this search. That is not the same as the patient not being
              registered — check the digits, or scan the card again.
            </p>
          </div>
        )}

        {!code && q === "" && (
          <p className="rounded-[var(--radius-md)] border border-dashed border-line p-5 text-sm text-ink-4">
            No patient loaded. Matches appear here after a search.
          </p>
        )}
      </div>
    </main>
  );
}
