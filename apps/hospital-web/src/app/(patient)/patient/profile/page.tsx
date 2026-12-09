import Link from "next/link";
import { Suspense } from "react";
import { KeyRound, PhoneCall, User } from "lucide-react";
import { PatientSections } from "@/components/patient/patient-sections";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatCnic,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { acceptStaffInvite } from "@/app/(shell)/staff/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { savePatientIdentity, updateEmergencyContact } from "./actions";
import { MedicalProfile } from "./medical-profile";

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
        subtitle="Update your details and medical profile, choose an emergency contact, or link a clinic record."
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
      </div>

      <PatientSections
        key={sp.section ?? sp.ok ?? "profile"}
        label="Profile sections"
        initialSection={
          sp.section === "link"
            ? "link"
            : sp.section === "medical"
              ? "medical"
              : sp.section === "staff"
              ? "staff"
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
                          autoComplete="given-name"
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
                          autoComplete="family-name"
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
                          autoComplete="bday"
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
            key: "medical",
            label: "Medical profile",
            content: patient ? (
              <Suspense fallback={<p className="text-sm text-ink-3">Loading your medical profile…</p>}>
                <MedicalProfile />
              </Suspense>
            ) : (
              <p className="text-sm text-ink-2">
                Save your personal details first. Then you can add your health history here.
              </p>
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
                        autoComplete="off"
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
                        autoComplete="off"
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
                        {patient ? (
                          <span>Leave both blank to clear</span>
                        ) : (
                          <span>
                            Save your <Link href="/patient/profile?section=personal" className="font-medium text-accent-ink underline">personal details</Link> first.
                          </span>
                        )}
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
                  title="Link a clinic record"
                  titleId="claim-record-heading"
                  description="Visited a Wumi clinic before creating your account? Link the record they made for you."
                >
                  {patient ? (
                    <p className="text-sm leading-relaxed text-ink-2">
                      Your account already has a Wumi record. If a clinic also registered you separately, ask
                      reception to merge the two records.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm leading-relaxed text-ink-2">
                        Search with your CNIC, then use your clinic code. No code? Reception can check your
                        original ID and link it for you.
                      </p>
                      <Link
                        href="/patient/welcome/find"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Find my clinic record</span>
                      </Link>
                    </div>
                  )}
                </SectionCard>
              </MotionEnter>
            ),
          },
          {
            key: "staff",
            label: "Staff invite",
            content: (
              <MotionEnter delayMs={120}>
                <SectionCard
                  title="Join a facility as staff"
                  titleId="staff-invite-heading"
                  description="Work at a Wumi clinic, hospital, lab or pharmacy? Enter the invite code your administrator gave you."
                >
                  <form action={acceptStaffInvite} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="from" value="profile" />
                    <label className="min-w-0 flex-1 basis-56 text-sm">
                      <span className="mb-1.5 block text-xs font-medium text-ink-2">Invite code</span>
                      <input name="inviteCode" required autoComplete="off" placeholder="e.g. WUMI-ABCD-1234" className={`${INPUT_CLASS} font-mono`} />
                    </label>
                    <SubmitButton className="min-h-11 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover">
                      Join facility
                    </SubmitButton>
                  </form>
                </SectionCard>
              </MotionEnter>
            ),
          },
        ]}
      />
    </div>
  );
}
