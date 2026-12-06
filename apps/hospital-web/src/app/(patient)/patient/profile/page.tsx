import Link from "next/link";
import { KeyRound, PhoneCall, ShieldCheck, User } from "lucide-react";
import { PatientSections } from "@/components/patient/patient-sections";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatCnic,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  probeUnclaimedRecord,
  redeemClaimCode,
  savePatientIdentity,
  updateEmergencyContact,
} from "./actions";

export const instant = false;

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none";

export default async function PatientProfilePage({
  searchParams,
}: {
  searchParams: Promise<{
    ok?: string;
    err?: string;
    section?: string;
    probe_id?: string;
    probe_initials?: string;
    probe_masked?: string;
    probe_year?: string;
  }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;

  const existingCnic =
    patient?.identifiers.find((i) => i.type === "cnic")?.value ?? "";
  const existingBform =
    patient?.identifiers.find((i) => i.type === "bform")?.value ?? "";
  const existingPassport =
    patient?.identifiers.find((i) => i.type === "passport")?.value ?? "";

  const defaultIdType = existingCnic
    ? "cnic"
    : existingBform
      ? "bform"
      : existingPassport
        ? "passport"
        : "cnic";
  const defaultIdValue = existingCnic
    ? formatCnic(existingCnic)
    : existingBform || existingPassport || "";

  return (
    <div className="space-y-8">
      <PageHeader
        title="My profile"
        subtitle="Update your details, choose an emergency contact, or link a clinic record."
      />

      <Link href="/patient/security" className="font-medium text-accent-ink underline">
        Account settings · Email, phone, password and devices
      </Link>

      <div>
        {sp.err && (
          <Banner tone="warn">
            {sp.err === "identity_version_unavailable"
              ? "Your clinic’s server could not verify the version of this record. Your changes were not saved. (identity_version_unavailable)"
              : refusal(sp.err)}
          </Banner>
        )}
        {sp.ok === "identity" && (
          <Banner>
            Your identity details have been saved to your Wumi record.
          </Banner>
        )}
        {sp.ok === "emergency" && (
          <Banner>Your emergency contact has been updated.</Banner>
        )}
        {sp.ok === "claimed" && (
          <Banner>
            Walk-in clinic record claimed and linked to your Wumi account.
          </Banner>
        )}
      </div>

      <PatientSections
        key={sp.probe_id ?? sp.section ?? sp.ok ?? "profile"}
        label="Profile sections"
        initialSection={
          sp.probe_id || sp.section === "link"
            ? "link"
            : sp.ok === "emergency" || sp.section === "contact"
              ? "contact"
              : "personal"
        }
        sections={[
          {
            key: "personal",
            label: "Personal details",
            content: (
              <MotionEnter>
                <SectionCard
                  title="Patient identity"
                  titleId="identity-form-heading"
                  description="Used on your Health Card, prescriptions, and laboratory orders."
                >
                  <form action={savePatientIdentity} className="space-y-4">
                    <input
                      name="baseVersion"
                      type="hidden"
                      value={patient?.base_version ?? 0}
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="givenName"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Given name
                        </label>
                        <input
                          id="givenName"
                          name="givenName"
                          type="text"
                          required
                          defaultValue={patient?.given_name ?? ""}
                          placeholder="e.g. Ayesha"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="familyName"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Family name
                        </label>
                        <input
                          id="familyName"
                          name="familyName"
                          type="text"
                          required
                          defaultValue={patient?.family_name ?? ""}
                          placeholder="e.g. Siddiqui"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="birthDate"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Date of birth
                        </label>
                        <input
                          id="birthDate"
                          name="birthDate"
                          type="date"
                          defaultValue={patient?.birth_date ?? ""}
                          className={`${INPUT_CLASS} font-mono tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="gender"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Gender
                        </label>
                        <select
                          id="gender"
                          name="gender"
                          defaultValue={patient?.gender ?? ""}
                          className={INPUT_CLASS}
                        >
                          <option value="">Select…</option>
                          <option value="female">Female</option>
                          <option value="male">Male</option>
                          <option value="other">Other</option>
                          <option value="unknown">Prefer not to say</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
                      <div>
                        <label
                          htmlFor="identifierType"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          ID type
                        </label>
                        <select
                          id="identifierType"
                          name="identifierType"
                          defaultValue={defaultIdType}
                          className={INPUT_CLASS}
                        >
                          <option value="cnic">CNIC</option>
                          <option value="bform">B-Form</option>
                          <option value="passport">Passport</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="identifierValue"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Identifier number (optional)
                        </label>
                        <input
                          id="identifierValue"
                          name="identifierValue"
                          type="text"
                          defaultValue={defaultIdValue}
                          placeholder="35202-1234567-1"
                          className={`${INPUT_CLASS} font-mono tabular-nums`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{ctx?.email ?? "Signed-in account"}</span>
                      </span>
                      <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover">
                        Save identity
                      </SubmitButton>
                    </div>
                  </form>
                </SectionCard>
              </MotionEnter>
            ),
          },
          {
            key: "contact",
            label: "Emergency contact",
            content: (
              <MotionEnter delayMs={60}>
                <SectionCard
                  title="Emergency contact"
                  titleId="emergency-contact-heading"
                  description="Shown on your Digital Health Card for emergency care teams."
                >
                  <form action={updateEmergencyContact} className="space-y-4">
                    <div>
                      <label
                        htmlFor="emergencyName"
                        className="mb-1.5 block text-xs font-medium text-ink-2"
                      >
                        Contact full name
                      </label>
                      <input
                        id="emergencyName"
                        name="emergencyName"
                        type="text"
                        defaultValue={patient?.emergency_contact?.name ?? ""}
                        placeholder="e.g. Tariq Siddiqui (Brother)"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="emergencyPhone"
                        className="mb-1.5 block text-xs font-medium text-ink-2"
                      >
                        Contact phone number
                      </label>
                      <input
                        id="emergencyPhone"
                        name="emergencyPhone"
                        type="tel"
                        defaultValue={patient?.emergency_contact?.phone ?? ""}
                        placeholder="+92 300 1234567"
                        className={`${INPUT_CLASS} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
                        <PhoneCall
                          className="h-3.5 w-3.5 text-tide"
                          aria-hidden="true"
                        />
                        <span>Leave both blank to clear</span>
                      </span>
                      <SubmitButton
                        disabled={!patient}
                        className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover disabled:opacity-50"
                      >
                        Save contact
                      </SubmitButton>
                    </div>
                  </form>
                </SectionCard>
              </MotionEnter>
            ),
          },
          {
            key: "link",
            label: "Link clinic record",
            content: (
              <MotionEnter delayMs={120}>
                <SectionCard
                  title="Claim a walk-in clinic record"
                  titleId="claim-record-heading"
                  description="Visited a Wumi clinic before creating an account? Look up your CNIC and enter the 6-digit claim code printed on your slip."
                >
                  <div className="space-y-4">
                    <form action={probeUnclaimedRecord} className="space-y-3">
                      <div>
                        <label
                          htmlFor="claimCnic"
                          className="mb-1.5 block text-xs font-medium text-ink-2"
                        >
                          Step 1 · Enter CNIC registered at the clinic
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="claimCnic"
                            name="claimCnic"
                            type="text"
                            required
                            placeholder="35202-1234567-1"
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                          />
                          <SubmitButton className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hover">
                            Find record
                          </SubmitButton>
                        </div>
                      </div>
                    </form>

                    {sp.probe_id && (
                      <form
                        action={redeemClaimCode}
                        className="space-y-3 rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface/50 p-4"
                      >
                        <input
                          type="hidden"
                          name="claimPatientId"
                          value={sp.probe_id}
                        />
                        <div className="flex items-start gap-2.5 text-xs text-ink">
                          <ShieldCheck
                            className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-semibold">
                              Unclaimed clinic record found
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-ink-2">
                              {[
                                sp.probe_initials
                                  ? `Initials: ${sp.probe_initials}`
                                  : null,
                                sp.probe_year
                                  ? `Birth year: ${sp.probe_year}`
                                  : null,
                                sp.probe_masked
                                  ? `CNIC: ${sp.probe_masked}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Match ready for verification"}
                            </p>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="claimCode"
                            className="mb-1.5 block text-xs font-medium text-ink-2"
                          >
                            Step 2 · Enter clinic claim code
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="claimCode"
                              name="claimCode"
                              type="text"
                              required
                              autoComplete="one-time-code"
                              placeholder="e.g. 482910"
                              className={`${INPUT_CLASS} font-mono tracking-widest tabular-nums`}
                            />
                            <SubmitButton className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                              <KeyRound
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Claim record</span>
                            </SubmitButton>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                </SectionCard>
              </MotionEnter>
            ),
          },
        ]}
      />
    </div>
  );
}
