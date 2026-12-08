import Link from "next/link";
import { PatientSections } from "@/components/patient/patient-sections";
import {
  AlertTriangle,
  CheckCircle2,
  HeartPulse,
  Pill,
  Plus,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatTimestamp,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import {
  PatientRefillsAndAdherence,
  type ActiveMedication,
  type MedicationAdherenceSummary,
  type PrescriptionRefillItem,
} from "@/components/patient/patient-refills-and-adherence";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadIntake, sectionOf } from "../health-history/intake-data";
import { describeSection, detailText, type SectionSummary } from "../health-history/summary";
import {
  addAssertedFact,
  deleteAssertedFact,
  updateAssertedFact,
} from "./actions";

export const instant = false;

type MedicationRequestRow = {
  id: string;
  status: string;
  medication_code_display: string | null;
  medication_code_code: string | null;
  dose_quantity: number | null;
  dose_unit: string | null;
  route: string | null;
  frequency: string | null;
  duration_days: number | null;
  dispense_quantity: number | null;
  refills_allowed: number | null;
  authored_on: string;
};

type MedicationDispenseRow = {
  id: string;
  medication_request_id: string | null;
  status: string;
  quantity_value: number | null;
  quantity_unit: string | null;
  handed_over_at: string | null;
  created_at: string;
};

type MedicalFactItem = {
  id: string;
  kind: "allergy" | "condition";
  code_display: string | null;
  clinical_status: string | null;
  verification_status: string | null;
  note: string | null;
  recorded_date: string | null;
  provenance?: {
    actor_name?: string | null;
    actor_role?: string | null;
    facility_name?: string | null;
  } | null;
};

type MedicalInfoPayload = {
  provider_recorded?: MedicalFactItem[];
  added_by_you?: MedicalFactItem[];
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none";

// Prescribers pick from these four codes (patients/[id]/actions.ts); patients read the plain words (Matrix D90).
const FREQUENCY_WORDS: Record<string, string> = { OD: "once daily", BD: "twice daily", TDS: "three times daily", QID: "four times daily" };

function formatDosage(rx: MedicationRequestRow): string {
  const parts: string[] = [];
  if (rx.dose_quantity != null) {
    parts.push(`${rx.dose_quantity}${rx.dose_unit ? ` ${rx.dose_unit}` : ""}`);
  }
  if (rx.route) parts.push(rx.route);
  if (rx.frequency) parts.push(FREQUENCY_WORDS[rx.frequency] ?? rx.frequency);
  if (rx.duration_days != null) parts.push(`${rx.duration_days} days`);
  return parts.join(" · ") || "As directed by prescriber";
}

// Dispensing completes a prescription, but the course is still being taken: same rule as migration 273.
function courseRunning(r: MedicationRequestRow, dispenses: { medication_request_id: string | null; status: string; handed_over_at: string | null }[]) {
  const now = Date.now();
  return r.status === "completed" && (r.duration_days ?? 0) > 0 &&
    dispenses.some((d) => d.medication_request_id === r.id && d.status === "completed" && d.handed_over_at &&
      Date.parse(d.handed_over_at) + (r.duration_days ?? 0) * 86_400_000 > now);
}

export default async function PatientMedicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let prescriptions: MedicationRequestRow[] = [];
  let dispenses: MedicationDispenseRow[] = [];
  let providerFacts: MedicalFactItem[] = [];
  let selfFacts: MedicalFactItem[] = [];
  let refills: PrescriptionRefillItem[] = [];
  let adherence: MedicationAdherenceSummary | null = null;
  let historyUnavailable = false;
  let informationUnavailable = false;
  let refillDataUnavailable = false;
  let loadError: string | null = null;
  let reportedMeds: SectionSummary | null = null;

  if (patient) {
    const [rxRes, dispRes, medInfoRes, refillsRes, adherenceRes, intakeRes] =
      await Promise.all([
        supabase
          .from("medication_requests")
          .select(
            "id, status, medication_code_display, medication_code_code, dose_quantity, dose_unit, route, frequency, duration_days, dispense_quantity, refills_allowed, authored_on",
          )
          .eq("patient_id", patient.id)
          .neq("status", "entered-in-error")
          .order("authored_on", { ascending: false })
          .limit(50),
        supabase
          .from("medication_dispenses")
          .select(
            "id, medication_request_id, status, quantity_value, quantity_unit, handed_over_at, created_at",
          )
          .eq("patient_id", patient.id)
          .neq("status", "entered-in-error")
          .order("handed_over_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.rpc("api_get_my_medical_info"),
        supabase
          .rpc("api_list_prescription_refills", {
            p_patient_id: null,
            p_facility_id: null,
            p_status: null,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
        supabase
          .rpc("api_get_medication_adherence_summary", {
            p_patient_id: null,
            p_days: 30,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
        loadIntake(supabase, { patientId: null }),
      ]);
    if (intakeRes.intake) reportedMeds = describeSection("medications", sectionOf(intakeRes.intake, "medications"));

    if (rxRes.error) loadError = rxRes.error.message;
    historyUnavailable = Boolean(dispRes.error);
    informationUnavailable = Boolean(medInfoRes.error);
    refillDataUnavailable = refillsRes.data == null;
    prescriptions = (rxRes.data ?? []) as MedicationRequestRow[];
    dispenses = (dispRes.data ?? []) as MedicationDispenseRow[];

    const medInfo = (medInfoRes.data ?? {}) as MedicalInfoPayload;
    providerFacts = Array.isArray(medInfo.provider_recorded)
      ? medInfo.provider_recorded
      : [];
    selfFacts = Array.isArray(medInfo.added_by_you) ? medInfo.added_by_you : [];

    refills = Array.isArray(refillsRes.data)
      ? (refillsRes.data as PrescriptionRefillItem[])
      : [];
    adherence =
      adherenceRes.data && typeof adherenceRes.data === "object"
        ? (adherenceRes.data as MedicationAdherenceSummary)
        : null;
  }

  const isCurrent = (r: MedicationRequestRow) => r.status === "active" || courseRunning(r, dispenses);
  const activeRx = prescriptions.filter(isCurrent);
  const activeMedications: ActiveMedication[] = activeRx.map((rx) => ({
    id: rx.id,
    name: rx.medication_code_display || rx.medication_code_code || "Medication",
    doseSummary: formatDosage(rx),
    refillsAllowed: rx.refills_allowed,
    issued: formatTimestamp(rx.authored_on).slice(0, 10),
    refillable: rx.status === "active" || rx.status === "completed",
  }));
  const pastRx = prescriptions.filter((r) => !isCurrent(r));
  const rxNameById = new Map<string, string>();
  for (const r of prescriptions) {
    rxNameById.set(
      r.id,
      r.medication_code_display || r.medication_code_code || "Prescription",
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="My medicines"
        subtitle="See what you have been prescribed, track doses and request refills."
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}
        {sp.ok === "added" && (
          <Banner>Added to your self-reported medical information.</Banner>
        )}
        {sp.ok === "updated" && (
          <Banner>Updated your self-reported medical entry.</Banner>
        )}
        {sp.ok === "deleted" && (
          <Banner>Removed from your self-reported medical information.</Banner>
        )}
      </div>

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to view prescriptions and manage your allergies and conditions."
            actionHref="/patient/profile"
            actionLabel="Link my clinic record"
          />
        </SectionCard>
      ) : (
        <PatientSections
          label="Medicine sections"
          initialSection={
            ["added", "updated", "deleted"].includes(sp.ok ?? "")
              ? "information"
              : "current"
          }
          sections={[
            {
              key: "current",
              label: "Current medicines",
              content: (
                <>
                  <PatientRefillsAndAdherence
                    activeMedications={activeMedications}
                    refills={refills}
                    adherence={adherence}
                    refillsUnavailable={refillDataUnavailable}
                    medicationUnavailable={Boolean(loadError)}
                  />
                  {reportedMeds && reportedMeds.items.length + reportedMeds.confirmed.length > 0 && (
                    <SectionCard
                      title="Medicines you told us about"
                      titleId="reported-medicines-heading"
                      description="From your medical profile. Reported by you until a clinician confirms it."
                      action={
                        <Link href="/patient/health-history/medications" className="inline-flex min-h-11 items-center text-xs font-medium text-accent-ink hover:underline">
                          Edit
                        </Link>
                      }
                    >
                      <ul className="divide-y divide-line text-sm">
                        {reportedMeds.items.map((item, i) => (
                          <li key={i} className="py-2">
                            <p className="font-medium text-ink">{item.title}</p>
                            {item.details.length > 0 && (
                              <p className="break-words text-xs text-ink-2">{detailText(item.details)}</p>
                            )}
                          </li>
                        ))}
                        {reportedMeds.confirmed.map((c) => (
                          <li key={c} className="py-2 text-ink">{c} <span className="text-xs text-ink-3">(confirmed by a clinician)</span></li>
                        ))}
                      </ul>
                    </SectionCard>
                  )}
                </>
              ),
            },
            {
              key: "history",
              label: "Medicine history",
              content: (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Past Medications */}
                  <MotionEnter delayMs={60}>
                    <SectionCard
                      title="Past prescriptions"
                      titleId="past-rx-heading"
                      description="Completed, stopped, or cancelled orders."
                      noPadding={pastRx.length === 0}
                    >
                      {loadError ? (
                        <p className="text-sm">
                          Previous prescriptions could not be loaded.
                        </p>
                      ) : pastRx.length === 0 ? (
                        <EmptyState
                          icon={
                            <CheckCircle2
                              className="h-5 w-5"
                              aria-hidden="true"
                            />
                          }
                          title="No past prescriptions"
                          description="Completed courses and historical prescriptions will be archived here."
                        />
                      ) : (
                        <ul className="divide-y divide-line">
                          {pastRx.map((rx) => (
                            <li
                              key={rx.id}
                              className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium text-ink">
                                    {rx.medication_code_display ||
                                      rx.medication_code_code ||
                                      "Medication"}
                                  </p>
                                  <StatusBadge status={rx.status} />
                                </div>
                                <p className="mt-0.5 text-xs text-ink-3">
                                  {formatDosage(rx)}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-3">
                                {formatTimestamp(rx.authored_on).slice(0, 10)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </SectionCard>
                  </MotionEnter>

                  {/* Pharmacy Dispense History */}
                  <MotionEnter delayMs={100}>
                    <SectionCard
                      title="Medicines collected from a pharmacy"
                      titleId="dispenses-heading"
                      description="Verified hand-overs recorded by participating pharmacies."
                      noPadding={dispenses.length === 0}
                    >
                      {historyUnavailable ? (
                        <p className="text-sm">
                          Collection history could not be loaded.
                        </p>
                      ) : dispenses.length === 0 ? (
                        <EmptyState
                          icon={<Pill className="h-5 w-5" aria-hidden="true" />}
                          title="No pharmacy dispenses recorded"
                          description="When a participating pharmacy dispenses a prescription, quantity and timestamp appear here."
                        />
                      ) : (
                        <ul className="divide-y divide-line">
                          {dispenses.map((d) => (
                            <li
                              key={d.id}
                              className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium text-ink">
                                    {(d.medication_request_id &&
                                      rxNameById.get(
                                        d.medication_request_id,
                                      )) ||
                                      "Dispensed medication"}
                                  </p>
                                  <StatusBadge status={d.status} />
                                </div>
                                {d.quantity_value != null && (
                                  <p className="mt-0.5 font-mono text-xs tabular-nums text-ink-3">
                                    Qty: {d.quantity_value}{" "}
                                    {d.quantity_unit ?? "units"}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-3">
                                {formatTimestamp(
                                  d.handed_over_at ?? d.created_at,
                                ).slice(0, 10)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </SectionCard>
                  </MotionEnter>
                </div>
              ),
            },
            {
              key: "information",
              label: "Allergies & health information",
              content: informationUnavailable ? (
                <Banner tone="warn">
                  Your allergies and medical information could not be loaded.
                  Refresh this page to try again.
                </Banner>
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Clinician-Recorded Facts */}
                  <MotionEnter delayMs={140}>
                    <SectionCard
                      title="Clinician-recorded allergies & conditions"
                      titleId="provider-facts-heading"
                      description="Verified entries documented during clinical encounters (read-only)."
                      noPadding={providerFacts.length === 0}
                    >
                      {providerFacts.length === 0 ? (
                        <EmptyState
                          icon={
                            <Stethoscope
                              className="h-5 w-5"
                              aria-hidden="true"
                            />
                          }
                          title="No clinician-recorded medical facts"
                          description="Allergies and diagnoses documented by your clinicians will appear here with full provenance."
                        />
                      ) : (
                        <ul className="divide-y divide-line">
                          {providerFacts.map((fact) => (
                            <li
                              key={fact.id}
                              className="space-y-1 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                      fact.kind === "allergy"
                                        ? "border-danger/35 bg-danger-surface text-danger"
                                        : "border-tide/35 bg-sunken text-tide"
                                    }`}
                                  >
                                    {fact.kind === "allergy" ? (
                                      <AlertTriangle
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <HeartPulse
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{fact.kind}</span>
                                  </span>
                                  <span className="text-sm font-semibold text-ink">
                                    {fact.code_display ||
                                      fact.note ||
                                      "Recorded fact"}
                                  </span>
                                </div>
                                {fact.clinical_status && (
                                  <StatusBadge status={fact.clinical_status} />
                                )}
                              </div>
                              {fact.note && fact.code_display && (
                                <p className="text-xs text-ink-2">
                                  {fact.note}
                                </p>
                              )}
                              {fact.provenance && (
                                <p className="font-mono text-[11px] text-ink-3">
                                  Recorded by{" "}
                                  {[
                                    fact.provenance.actor_name,
                                    fact.provenance.facility_name,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ") || "Clinician"}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </SectionCard>
                  </MotionEnter>

                  {/* Patient-Asserted CRUD */}
                  <MotionEnter delayMs={180}>
                    <SectionCard
                      title="Reported by you"
                      titleId="self-facts-heading"
                      description="Share self-reported allergies, chronic conditions, or over-the-counter medicines with your care team."
                    >
                      <form
                        action={addAssertedFact}
                        className="mb-5 space-y-3 rounded-[var(--radius-sm)] border border-line bg-sunken/50 p-4"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="factKind"
                              className="mb-1 block text-xs font-medium text-ink-2"
                            >
                              Category
                            </label>
                            <select
                              id="factKind"
                              name="kind"
                              className={INPUT_CLASS}
                            >
                              <option value="allergy">Allergy</option>
                              <option value="condition">
                                Condition / OTC Note
                              </option>
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="factStatus"
                              className="mb-1 block text-xs font-medium text-ink-2"
                            >
                              Status
                            </label>
                            <select
                              id="factStatus"
                              name="clinicalStatus"
                              className={INPUT_CLASS}
                            >
                              <option value="active">Active</option>
                              <option value="inactive">Inactive</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="factDisplay"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Name (e.g. Penicillin allergy, Type 2 Diabetes,
                            Vitamin D3 OTC)
                          </label>
                          <input
                            id="factDisplay"
                            name="display"
                            type="text"
                            required
                            placeholder="Enter allergy, condition, or OTC medication"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="factNote"
                            className="mb-1 block text-xs font-medium text-ink-2"
                          >
                            Reaction or notes (optional)
                          </label>
                          <input
                            id="factNote"
                            name="note"
                            type="text"
                            placeholder="e.g. Mild rash; taking 1000 IU daily"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div className="flex justify-end">
                          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Add to my info</span>
                          </SubmitButton>
                        </div>
                      </form>

                      {selfFacts.length === 0 ? (
                        <p className="text-center text-xs text-ink-3">
                          You haven&apos;t added any self-reported entries yet.
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {selfFacts.map((fact) => (
                            <li
                              key={fact.id}
                              className="rounded-[var(--radius-sm)] border border-line bg-sunken/40 p-3.5"
                            >
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                      fact.kind === "allergy"
                                        ? "border-danger/35 bg-danger-surface text-danger"
                                        : "border-tide/35 bg-surface text-tide"
                                    }`}
                                  >
                                    {fact.kind}
                                  </span>
                                  <span className="text-sm font-semibold text-ink">
                                    {fact.code_display ||
                                      fact.note ||
                                      "Self-reported entry"}
                                  </span>
                                </div>
                                <form action={deleteAssertedFact}>
                                  <input
                                    type="hidden"
                                    name="kind"
                                    value={fact.kind}
                                  />
                                  <input
                                    type="hidden"
                                    name="id"
                                    value={fact.id}
                                  />
                                  <SubmitButton
                                    aria-label="Remove self-reported entry"
                                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-2.5 py-1 text-[11px] font-semibold text-danger hover:bg-danger/20"
                                  >
                                    <Trash2
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                    <span>Remove</span>
                                  </SubmitButton>
                                </form>
                              </div>

                              <form
                                action={updateAssertedFact}
                                className="grid gap-2 sm:grid-cols-[120px_minmax(0,1fr)_auto]"
                              >
                                <input
                                  type="hidden"
                                  name="kind"
                                  value={fact.kind}
                                />
                                <input
                                  type="hidden"
                                  name="id"
                                  value={fact.id}
                                />
                                <select
                                  name="clinicalStatus"
                                  aria-label="Entry status"
                                  defaultValue={
                                    fact.clinical_status ?? "active"
                                  }
                                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-1.5 text-xs text-ink"
                                >
                                  <option value="active">Active</option>
                                  <option value="inactive">Inactive</option>
                                  <option value="resolved">Resolved</option>
                                </select>
                                <input
                                  type="text"
                                  name="note"
                                  aria-label="Entry note"
                                  defaultValue={fact.note ?? ""}
                                  placeholder="Update note…"
                                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                                />
                                <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink hover:bg-hover">
                                  Save
                                </SubmitButton>
                              </form>
                            </li>
                          ))}
                        </ul>
                      )}
                    </SectionCard>
                  </MotionEnter>
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
