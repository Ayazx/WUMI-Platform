import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { SubmitButton } from "@/components/ui/submit-button";
import { createOrder, finalizeEncounter, prescribe, saveEncounter } from "./actions";

export const instant = false;

type Summary = {
  access?: Record<string, unknown>;
  summary?: {
    allergies?: Record<string, string>[];
    active_problems?: Record<string, string>[];
    current_medications?: Record<string, string>[];
    recent_results?: Record<string, unknown>[];
  };
  timeline?: unknown[];
};

export default async function PatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string; mergedFrom?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const [
    { data: record, error: recordError },
    { data: summary },
    { data: encounters },
  ] = await Promise.all([
    supabase.rpc("api_get_patient_record", { p_patient_id: id }),
    supabase.rpc("api_get_clinician_summary", { p_patient_id: id }),
    supabase.rpc("api_list_patient_encounters", { p_patient_id: id }),
  ]);

  // A record you cannot read is not an empty record. Showing "0 problems, 0 allergies" to a clinician
  // who has lost access is a lie about the patient, and a dangerous one: it reads as "nothing wrong".
  if (recordError || !record) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">This record is not open to you</h1>
        {sp.ok === "signed" && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-accent/30 bg-accent-surface/40 px-3 py-2 text-sm text-accent-ink"
          >
            Encounter signed and closed.
          </p>
        )}
        {/* Deliberately not refusal(): the generic "your role cannot look patients up" copy is about
            the reception lookup, and it would be a lie here. The reason is stated below instead. */}
        <p className="mt-2 max-w-prose text-sm text-ink-2">
          You are signed in, but nothing on this patient is visible to you right now.
        </p>
        <p className="mt-4 max-w-prose text-sm text-ink-3">
          Access to a patient record comes from treatment, the patient&apos;s consent, or break-glass.
          A visit that has been signed and closed is no longer an open treatment relationship — which
          is why signing a visit removes the record from your list. Nothing has been lost: the note is
          stored, and the patient can still show it to you.
        </p>
        <Link href="/queue" className="mt-6 inline-block text-sm text-accent-ink underline">
          Back to the queue
        </Link>
      </div>
    );
  }

  const patient = (record ?? {}) as Record<string, string> & {
    merged?: boolean;
    requested_id?: string;
  };

  // A merged record resolves to the survivor (ADR-0012). Every other read on this page — summary,
  // encounters, care thread — is keyed by the id in the URL, so the page redirects once rather than
  // showing a survivor's name above a duplicate's empty summary. The banner carries the fact forward.
  if (patient.merged === true && patient.requested_id) {
    redirect(`/patients/${patient.id}?mergedFrom=${patient.requested_id}`);
  }
  const view = (summary ?? {}) as Summary;
  const access = view.access ?? {};
  const s = view.summary ?? {};
  const visits = (encounters ?? []) as {
    id: string;
    status: string;
    period_start: string | null;
    reason: string | null;
    note: string | null;
    assessment: string | null;
    updated_at: string;
  }[];
  const draft = visits.find((v) => v.status === "in-progress");

  const [{ data: thread }, { data: formulary }] = draft
    ? await Promise.all([
        supabase.rpc("api_get_care_thread", { p_encounter_id: draft.id }),
        supabase
          .from("codes")
          .select("code, display")
          .eq("system", "urn:wumi:formulary")
          .order("display")
          .limit(60),
      ])
    : [{ data: null }, { data: null }];

  const items = ((thread as { items?: Record<string, string>[] } | null)?.items ?? []);
  const meds = (formulary ?? []) as { code: string; display: string }[];

  return (
    <div>

      <header className="mb-4">
        {/* A merged record answers with the survivor (ADR-0012), and the page says which id was asked
            for. Silence here would let a desk believe it opened the record it typed. */}
        {sp.mergedFrom && (
          <p className="mb-3 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn">
            You opened a record that has been merged into this one. Everything below is the surviving
            patient; the record you asked for ({sp.mergedFrom.slice(0, 8)}…) is kept, not deleted, and can be
            separated again by an administrator.
          </p>
        )}
        <h1 className="text-2xl font-semibold">
          {patient.given_name} {patient.family_name}
        </h1>
        <p className="mt-1 text-sm text-ink-3">
          {patient.app_id} · {patient.gender} · born {patient.birth_date}
        </p>
      </header>

      <p className="mb-6 inline-block rounded-lg border border-line-strong px-3 py-1.5 text-xs text-ink-2">
        consent posture: <b>{String(access.posture ?? "—")}</b> · encounters{" "}
        {access.consent_encounters ? "granted" : "not granted"} · labs{" "}
        {access.consent_labs ? "granted" : "not granted"} · prescriptions{" "}
        {access.consent_prescriptions ? "granted" : "not granted"}
        {" · "}
        {/* Offered only on this branch: the record itself loaded, so the export RPC — which runs the
            same access check — will not refuse. The route still answers 403 if it does. */}
        <a
          href={`/api/patients/${id}/export`}
          className="text-accent-ink underline underline-offset-2"
        >
          Download record
        </a>
      </p>

      {(sp.ok || sp.err) && (
        <p
          role="status"
          className={
            sp.err
              ? "mb-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn"
              : "mb-6 rounded-lg border border-accent/30 bg-accent-surface/40 px-3 py-2 text-sm text-accent-ink"
          }
        >
          {sp.err
            ? refusal(sp.err)
            : ({
                saved: "Encounter saved.",
                encounter: "Encounter saved.",
                signed: "Encounter signed and closed.",
                ordered: "Test ordered — it is now in the lab inbox.",
                prescribed: "Prescription written — it is now in the pharmacy inbox.",
              } as Record<string, string>)[sp.ok ?? ""] ?? "Saved."}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Active problems" rows={s.active_problems} nameKey="code_display" />
        <Panel title="Allergies" rows={s.allergies} nameKey="code_display" />
        <Panel title="Current medications" rows={s.current_medications} nameKey="code_display" />
        <Panel title="Recent results" rows={s.recent_results} nameKey="code_display" />
      </div>

      {draft && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <form action={createOrder} className="rounded-xl border border-line bg-raised p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
              Order a test
            </h2>
            <input type="hidden" name="patientId" value={id} />
            <input type="hidden" name="encounterId" value={draft.id} />
            <input type="hidden" name="system" value="http://loinc.org" />
            <div className="grid gap-3">
              <select name="code" aria-label="Diagnosis code" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm">
                {[["58410-2", "CBC panel"], ["4548-4", "HbA1c"], ["2345-7", "Glucose"], ["2160-0", "Creatinine"]].map(([c, d]) => (
                  <option key={c} value={c}>{d} ({c})</option>
                ))}
              </select>
              <input name="display" required placeholder="Test name" defaultValue="CBC panel" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
              <input name="reason" placeholder="Clinical reason" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
              <SubmitButton className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
                Send to lab
              </SubmitButton>
            </div>
          </form>
          <form action={prescribe} className="rounded-xl border border-line bg-raised p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
              Prescribe
            </h2>
            <input type="hidden" name="patientId" value={id} />
            <input type="hidden" name="encounterId" value={draft.id} />
            <div className="grid gap-3">
              <select name="medication" aria-label="Medication" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm">
                {meds.map((m) => (
                  <option key={m.code} value={`${m.code}|${m.display}`}>{m.display}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <select name="frequency" aria-label="Frequency" className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-sm">
                  {["OD", "BD", "TDS", "QID"].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <input name="durationDays" aria-label="Duration (days)" type="number" min="1" defaultValue="7" className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-sm" />
                <input name="dispenseQuantity" aria-label="Dispense quantity" type="number" min="1" defaultValue="14" className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-sm" />
                <select name="doseUnit" aria-label="Dose unit" defaultValue="tablet" className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-sm">
                  {["tablet", "capsule", "ml", "mg", "mcg", "vial", "puff", "drop", "unit"].map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <input name="instructions" placeholder="Instructions (after meals…)" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-xs text-warn">
                <input type="checkbox" name="allergyOverride" className="accent-accent" />
                override allergy block
              </label>
              <input name="allergyOverrideReason" placeholder="Override reason" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
              <SubmitButton className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
                Prescribe
              </SubmitButton>
            </div>
          </form>
        </div>
      )}

      {draft && items.length > 0 && (
        <section className="mt-6 rounded-xl border border-line bg-raised p-5">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
            This encounter · {items.length}
          </h2>
          <ul className="divide-y divide-line">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 py-2 text-sm">
                <span className="rounded bg-raised px-2 py-0.5 text-xs uppercase text-ink-3">
                  {it.entry_type?.replace("_", " ")}
                </span>
                <span className="text-ink-2">{it.title}</span>
                <span className="ml-auto text-xs text-ink-4">{it.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-xl border border-line bg-raised p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
          Encounter history · {visits.length}
        </h2>
        <ul className="divide-y divide-line">
          {visits.slice(0, 8).map((v) => (
            <li key={v.id} className="py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="rounded bg-raised px-2 py-0.5 text-xs uppercase text-ink-3">
                  {v.status}
                </span>
                <Link href={`/visits/${v.id}`} className="text-accent-ink hover:underline">
                  {v.reason ?? "View visit"}
                </Link>
                <span className="ml-auto text-xs text-ink-4">
                  {v.period_start?.slice(0, 16).replace("T", " ")}
                </span>
              </div>
              {v.note && (
                <p className="mt-1 line-clamp-2 text-ink-3">{v.note}</p>
              )}
            </li>
          ))}
          {visits.length === 0 && (
            <li className="py-3 text-sm text-ink-4">No encounters yet.</li>
          )}
        </ul>
      </section>

      <section className="mt-8 rounded-xl border border-line bg-raised p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
          {draft ? "Continue open visit" : "New encounter"}
        </h2>

        <form key={draft?.updated_at ?? "new"} action={saveEncounter} className="grid gap-3">
          <input type="hidden" name="patientId" value={id} />
          {/* The open draft, if there is one. Without this the form minted a NEW encounter on every
              save — which is why a patient's history filled with empty in-progress visits. */}
          <input type="hidden" name="encounterId" value={draft?.id ?? ""} />
          {/* The version this page read. If a colleague saves first, the server refuses rather than
              letting this form quietly replace their note (G-65). */}
          <input type="hidden" name="expectedUpdatedAt" value={draft?.updated_at ?? ""} />
          <input
            name="reason"
            defaultValue={draft?.reason ?? ""}
            placeholder="Reason for visit"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
          <textarea
            name="note"
            rows={5}
            defaultValue={draft?.note ?? ""}
            placeholder="Clinical note"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
          <textarea
            name="assessment"
            rows={3}
            defaultValue={draft?.assessment ?? ""}
            placeholder="Assessment"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
          <SubmitButton className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
            Save encounter
          </SubmitButton>
        </form>

        {/* The action existed with no control on any screen, so a visit could never be closed: every
            patient accumulated open in-progress encounters. Signing is what makes a note final. */}
        {draft && (
          <form action={finalizeEncounter} className="mt-4 border-t border-line pt-4">
            <input type="hidden" name="patientId" value={id} />
            <input type="hidden" name="encounterId" value={draft.id} />
            <p className="mb-2 text-xs text-ink-4">
              Signing closes this visit. The note stays readable and can only be changed by an
              addendum — it cannot be edited after signing.
            </p>
            <SubmitButton className="rounded-lg border border-line-strong px-4 py-2 text-sm text-ink-2 hover:bg-raised">
              Sign and close encounter
            </SubmitButton>
          </form>
        )}
      </section>

    </div>
  );
}

function Panel({
  title,
  rows,
  nameKey,
}: {
  title: string;
  rows?: Record<string, unknown>[];
  nameKey: string;
}) {
  const visible = (rows ?? []).filter((r) => r.status !== "entered-in-error");
  return (
    <section className="rounded-xl border border-line bg-raised p-5">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
        {title} · {visible.length}
      </h2>
      <ul className="space-y-1 text-sm text-ink-2">
        {visible.slice(0, 8).map((r, i) => {
          const isProvisional =
            r.is_provisional === true ||
            r.is_provisional === "true" ||
            r.status === "preliminary";
          return (
            <li key={i} className="flex items-baseline gap-2">
              <span>
                {String(
                  r[nameKey] ??
                    r.code_display ??
                    r.medication_code_display ??
                    r.display ??
                    "—",
                )}
              </span>
              {/* A result without its number is a filename. The flag is the database's own
                  interpretation, computed on write against the reference range. */}
              {(r.value_quantity != null || Boolean(r.value_string)) && (
                <span className="text-xs tabular-nums text-ink-3">
                  {String(r.value_quantity ?? r.value_string)}
                  {r.value_unit ? ` ${String(r.value_unit)}` : ""}
                </span>
              )}
              {Boolean(r.interpretation) && (
                <span
                  className={`rounded px-1 text-[10px] font-semibold uppercase ${
                    ["L", "H", "LL", "HH", "A"].includes(String(r.interpretation))
                      ? "bg-danger-surface text-danger"
                      : "text-ink-4"
                  }`}
                >
                  {String(r.interpretation)}
                </span>
              )}
              {isProvisional && (
                <span className="rounded border border-warn/40 bg-warn-surface px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warn">
                  PROVISIONAL
                </span>
              )}
            </li>
          );
        })}
        {/* Never truncate silently: a list that hides four medications reads as a complete list. */}
        {visible.length > 8 && (
          <li className="text-ink-4">and {visible.length - 8} more</li>
        )}
        {visible.length === 0 && <li className="text-ink-4">None.</li>}
      </ul>
    </section>
  );
}
