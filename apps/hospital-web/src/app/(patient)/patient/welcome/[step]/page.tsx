import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ClipboardList, IdCard, KeyRound, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { isWelcomeSlug, NO_ID_REASONS, welcomePath, type OnboardingState } from "@/lib/patient-onboarding.mjs";
import { readOnboardingState } from "@/lib/patient-onboarding-state";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  answerEntryQuestion,
  chooseOnboardingPath,
  claimWithClinicCode,
  claimWithOtp,
  findClinicRecord,
  finishLater,
  markRecordNotMe,
  requestClaimOtp,
  requestInPersonClaim,
  saveMinimumIdentity,
} from "../actions";
import { IdentityCheck } from "./identity-check";

export const instant = false;

const INPUT =
  "min-h-11 w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-base text-ink placeholder:text-ink-4 outline-none focus:border-accent-ink";
const PRIMARY =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
const CHOICE =
  "flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] border border-line-strong bg-raised px-4 py-3 text-start text-sm font-medium text-ink shadow-[var(--lift-sm)] hover:border-accent-ink hover:bg-hover";
const QUIET = "font-medium text-accent-ink underline-offset-4 hover:underline";

const STEP_NUMBER: Record<string, number> = {
  question: 1, find: 2, setup: 2, confirm: 3, identity: 3, code: 4, lost: 4, otp: 4, desk: 4, intake: 4, waiting: 4,
};

const NOTICES: Record<string, string> = {
  no_match:
    "We couldn't find a clinic record to link. You can still set up your profile now, or let your doctor help at your first visit.",
  not_me: "Thanks for telling us. That record stays private. Let's set up your own profile.",
  existing_record: "It looks like a clinic already created a record for you. Find it here and link it to your account.",
  otp_unavailable: "We can't send a code for this record. Reception can check your ID and link it instead.",
  locked: "For your safety, this record can now only be linked at reception, after they check your original ID.",
  cannot_link: "This record can't be linked online. Reception can check your ID and link it for you.",
};

function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

function RequestId() {
  return <Hidden name="requestId" value={crypto.randomUUID()} />;
}

/** The state version this screen was drawn from, so the write needs no second read. */
function Version({ state }: { state: OnboardingState | null }) {
  return state ? <Hidden name="version" value={String(state.version)} /> : null;
}

function WhyWeAsk() {
  return (
    <details className="rounded-[var(--radius-sm)] border border-line bg-band/50 px-3.5 py-2.5 text-sm text-ink-2">
      <summary className="cursor-pointer font-medium text-ink">Why we ask for your CNIC</summary>
      <p className="mt-2 leading-relaxed">
        Clinics register patients by CNIC or B-form. We use it only to find a record a clinic already made for you.
        Your CNIC alone never opens a record: you also need your clinic code, or reception checks your original ID.
        We never show your CNIC in full.
      </p>
    </details>
  );
}

export default async function WelcomeStepPage({
  params,
  searchParams,
}: {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ err?: string; notice?: string; then?: string }>;
}) {
  const [{ step }, sp] = await Promise.all([params, searchParams]);
  if (!isWelcomeSlug(step)) notFound();

  const supabase = await createServerSupabase();
  const state = await readOnboardingState(supabase);
  if (state?.next_step === "done") redirect("/patient");
  if (state) {
    const current = welcomePath(state.next_step);
    if (["confirm", "code", "lost", "otp"].includes(step) && !state.candidate) redirect(current);
    if (step === "desk" && state.pending_claim_assist?.kind !== "in_person") redirect(current);
    if (step === "question" && state.has_patient_row) redirect(current);
  }

  const number = STEP_NUMBER[step] ?? 1;
  const masked = state?.candidate?.masked;
  const notice = sp.notice ? NOTICES[sp.notice] : null;
  const error =
    sp.err === "wrong_code"
      ? "That code didn't match. Check it and try again. After too many tries, reception will need to help."
      : sp.err
        ? refusal(sp.err)
        : null;

  return (
    <div className="mx-auto w-full max-w-lg space-y-6 py-2">
      <div>
        <p className="text-xs font-medium text-ink-3">Step {number} of 4</p>
        <div
          role="progressbar"
          aria-label="Profile setup progress"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={number}
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-sunken"
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${number * 25}%` }} />
        </div>
      </div>

      {!state && <Banner tone="warn">We couldn&apos;t load your setup progress. Reload the page to try again.</Banner>}
      {notice && <Banner tone="warn">{notice}</Banner>}
      {error && <Banner tone="danger">{error}</Banner>}

      {step === "question" && (
        <section aria-labelledby="q1" className="space-y-4">
          <h1 id="q1" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">
            Have you been to a clinic or hospital that uses Wumi?
          </h1>
          <p className="text-sm text-ink-2">If a clinic already registered you, we can link that record to this account.</p>
          <form action={answerEntryQuestion} className="space-y-3">
            <RequestId />
            <Version state={state} />
            {[
              ["visited_before", "Yes, I have", "Find my record"],
              ["not_sure", "I'm not sure", "Check if a clinic registered me"],
              ["never_visited", "No, this is my first time", "Set up my profile"],
            ].map(([value, label, hint]) => (
              <button key={value} name="answer" value={value} type="submit" className={CHOICE}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-xs text-ink-3">{hint}</span>
                </span>
              </button>
            ))}
          </form>
        </section>
      )}

      {step === "find" && (
        <section aria-labelledby="find" className="space-y-4">
          <h1 id="find" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">
            {state?.entry_answer === "not_sure" ? "Let's check if a clinic registered you" : "Find your clinic record"}
          </h1>
          <form action={findClinicRecord} className="space-y-4">
            <RequestId />
            <div>
              <label htmlFor="identifier" className="mb-1.5 block text-sm font-medium text-ink">
                CNIC or B-form number
              </label>
              <input
                id="identifier"
                name="identifier"
                inputMode="numeric"
                autoComplete="off"
                required
                placeholder="35202-1234567-1"
                aria-describedby="identifier-help"
                className={`${INPUT} font-mono tabular-nums`}
              />
              <p id="identifier-help" className="mt-1.5 text-xs text-ink-3">13 digits. Dashes are optional.</p>
            </div>
            <WhyWeAsk />
            <SubmitButton className={PRIMARY}>Search</SubmitButton>
          </form>
          <Link href="/patient/welcome/setup" className={`block text-sm ${QUIET}`}>
            Skip this and set up my profile
          </Link>
        </section>
      )}

      {step === "confirm" && (
        <section aria-labelledby="confirm" className="space-y-4">
          <h1 id="confirm" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">Is this you?</h1>
          <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-tide/35 bg-raised p-4 shadow-[var(--lift-sm)]">
            <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-tide" aria-hidden="true" />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ink-3">Initials</dt>
              <dd className="font-semibold text-ink">{masked?.initials ?? "Not shown"}</dd>
              <dt className="text-ink-3">Born in</dt>
              <dd className="font-mono tabular-nums text-ink">{masked?.birth_year ?? "Not shown"}</dd>
              <dt className="text-ink-3">CNIC</dt>
              <dd className="font-mono tabular-nums text-ink">{masked?.masked_identifier ?? "Not shown"}</dd>
            </dl>
          </div>
          <p className="text-sm text-ink-2">To keep records safe, you need one more check before we link it.</p>
          <div className="space-y-3">
            <Link href="/patient/welcome/code" className={CHOICE}>
              <KeyRound className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Yes, I have my clinic code</span>
                <span className="block text-xs text-ink-3">The 6-digit code on the slip from your clinic</span>
              </span>
            </Link>
            <Link href="/patient/welcome/lost" className={CHOICE}>
              <IdCard className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Yes, but I don&apos;t have a code</span>
                <span className="block text-xs text-ink-3">Lost it or never got one</span>
              </span>
            </Link>
            <form action={markRecordNotMe}>
              <RequestId />
              <button type="submit" className={CHOICE}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">No, this isn&apos;t me</span>
                  <span className="block text-xs text-ink-3">Set up my own profile instead</span>
                </span>
              </button>
            </form>
          </div>
        </section>
      )}

      {step === "code" && (
        <section aria-labelledby="code" className="space-y-4">
          <h1 id="code" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">Enter your clinic code</h1>
          <form action={claimWithClinicCode} className="space-y-4">
            <div>
              <label htmlFor="clinic-code" className="mb-1.5 block text-sm font-medium text-ink">Clinic code</label>
              <input id="clinic-code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={12}
                className={`${INPUT} font-mono tracking-widest tabular-nums`} />
            </div>
            <SubmitButton className={PRIMARY}>Link my record</SubmitButton>
          </form>
          <Link href="/patient/welcome/lost" className={`block text-sm ${QUIET}`}>I don&apos;t have my code</Link>
        </section>
      )}

      {step === "lost" && (
        <section aria-labelledby="lost" className="space-y-4">
          <h1 id="lost" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">No code? We can still link it</h1>
          <p className="text-sm text-ink-2">Choose how you&apos;d like to prove the record is yours.</p>
          {sp.notice !== "otp_unavailable" && sp.notice !== "locked" && sp.notice !== "cannot_link" && (
            <form action={requestClaimOtp}>
              <RequestId />
              <button type="submit" className={CHOICE}>
                <KeyRound className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Send a code to the phone my clinic has</span>
                  <span className="block text-xs text-ink-3">Only if the clinic checked your phone number</span>
                </span>
              </button>
            </form>
          )}
          <form action={requestInPersonClaim}>
            <RequestId />
            <button type="submit" className={CHOICE}>
              <IdCard className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Verify me at reception</span>
                <span className="block text-xs text-ink-3">Bring your original CNIC to your next visit</span>
              </span>
            </button>
          </form>
          <Link href="/patient/welcome/confirm" className={`inline-flex items-center gap-1.5 text-sm ${QUIET}`}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Link>
        </section>
      )}

      {step === "otp" && (
        <section aria-labelledby="otp" className="space-y-4">
          <h1 id="otp" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">Enter the code we sent</h1>
          <p className="text-sm text-ink-2">We sent a 6-digit code to the phone your clinic has. It works for 10 minutes.</p>
          <form action={claimWithOtp} className="space-y-4">
            <RequestId />
            <div>
              <label htmlFor="otp-code" className="mb-1.5 block text-sm font-medium text-ink">One-time code</label>
              <input id="otp-code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                className={`${INPUT} font-mono tracking-widest tabular-nums`} />
            </div>
            <SubmitButton className={PRIMARY}>Link my record</SubmitButton>
          </form>
          <Link href="/patient/welcome/lost?notice=otp_unavailable" className={`block text-sm ${QUIET}`}>
            I didn&apos;t get a code
          </Link>
        </section>
      )}

      {step === "desk" && (
        <section aria-labelledby="desk" className="space-y-4">
          <h1 id="desk" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">Reception will link your record</h1>
          <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm text-ink-2 shadow-[var(--lift-sm)]">
            <p className="font-semibold text-ink">At your next visit:</p>
            <ol className="mt-2 list-decimal space-y-1 ps-5">
              <li>Tell reception you want to link your Wumi account.</li>
              <li>Show your original CNIC (not a photocopy).</li>
              <li>Once they check it, your visits and health card appear here.</li>
            </ol>
          </div>
          <Link href="/patient" className={PRIMARY}>Go to my home page</Link>
          <Link href="/patient/welcome/question" className={`block text-sm ${QUIET}`}>Start over instead</Link>
        </section>
      )}

      {step === "setup" && (
        <section aria-labelledby="setup" className="space-y-4">
          <h1 id="setup" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">
            How would you like to set up your health profile?
          </h1>
          <form action={chooseOnboardingPath} className="space-y-3">
            <RequestId />
            <Version state={state} />
            <button name="path" value="self_onboard" type="submit" className={CHOICE}>
              <ClipboardList className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Set it up now</span>
                <span className="block text-xs text-ink-3">About 10 to 15 minutes. Save and continue any time.</span>
              </span>
            </button>
            <button name="path" value="defer_to_clinician" type="submit" className={CHOICE}>
              <Stethoscope className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">My doctor will help me at my first visit</span>
                <span className="block text-xs text-ink-3">We only need a few basic details now.</span>
              </span>
            </button>
          </form>
          {state?.entry_answer !== "never_visited" && (
            <Link href="/patient/welcome/find" className={`block text-sm ${QUIET}`}>Search for my clinic record again</Link>
          )}
        </section>
      )}

      {step === "identity" && (
        <section aria-labelledby="identity" className="space-y-4">
          <h1 id="identity" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">A few basic details</h1>
          <p className="text-sm text-ink-2">Clinics need these to know it&apos;s you.</p>
          <form action={saveMinimumIdentity} className="space-y-4">
            <RequestId />
            <Hidden name="then" value={sp.then === "defer" ? "defer" : ""} />
            <IdentityCheck />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="givenName" className="mb-1.5 block text-sm font-medium text-ink">First name</label>
                <input id="givenName" name="givenName" required autoComplete="given-name" className={INPUT} />
              </div>
              <div>
                <label htmlFor="familyName" className="mb-1.5 block text-sm font-medium text-ink">Family name</label>
                <input id="familyName" name="familyName" required autoComplete="family-name" className={INPUT} />
              </div>
              <div>
                <label htmlFor="birthDate" className="mb-1.5 block text-sm font-medium text-ink">Date of birth</label>
                <input id="birthDate" name="birthDate" type="date" required autoComplete="bday" className={`${INPUT} font-mono tabular-nums`} />
              </div>
              <div>
                <label htmlFor="gender" className="mb-1.5 block text-sm font-medium text-ink">Sex</label>
                <select id="gender" name="gender" required defaultValue="" className={INPUT}>
                  <option value="" disabled>Select…</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                  <option value="unknown">Prefer not to say</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-ink">Mobile number</label>
              <input id="phone" name="phone" type="tel" required autoComplete="tel" placeholder="0300 1234567"
                className={`${INPUT} font-mono tabular-nums`} />
            </div>
            <fieldset className="space-y-3">
              <legend className="mb-1.5 text-sm font-medium text-ink">ID document</legend>
              <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
                <div>
                  <label htmlFor="idType" className="mb-1.5 block text-xs font-medium text-ink-2">Type</label>
                  <select id="idType" name="idType" defaultValue="cnic" className={INPUT}>
                    <option value="cnic">CNIC</option>
                    <option value="bform">B-form</option>
                    <option value="passport">Passport</option>
                    <option value="none">I don&apos;t have one yet</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="idValue" className="mb-1.5 block text-xs font-medium text-ink-2">Number</label>
                  <input id="idValue" name="idValue" autoComplete="off" placeholder="35202-1234567-1" className={`${INPUT} font-mono tabular-nums`} />
                </div>
              </div>
              <div>
                <label htmlFor="noIdReason" className="mb-1.5 block text-xs font-medium text-ink-2">
                  If you don&apos;t have an ID yet, tell us why
                </label>
                <select id="noIdReason" name="noIdReason" defaultValue="" className={INPUT}>
                  <option value="">Not needed, I entered my ID</option>
                  {NO_ID_REASONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </fieldset>
            <WhyWeAsk />
            <SubmitButton className={PRIMARY}>Save and continue</SubmitButton>
          </form>
        </section>
      )}

      {step === "intake" && (
        <section aria-labelledby="intake" className="space-y-4">
          <h1 id="intake" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">Next: your health history</h1>
          <p className="text-sm text-ink-2">
            Allergies, medicines, conditions, surgeries, family history and vaccines. It takes about 10 to 15 minutes,
            and you can stop and come back at any time. Your doctor will review what you add.
          </p>
          <Link href="/patient/health-history" className={PRIMARY}>Start my health history</Link>
        </section>
      )}

      {step === "waiting" && (
        <section aria-labelledby="waiting" className="space-y-4">
          <h1 id="waiting" className="font-serif text-2xl leading-tight text-ink sm:text-3xl">You&apos;re all set for now</h1>
          <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-tide/35 bg-raised p-4 text-sm text-ink-2 shadow-[var(--lift-sm)]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-tide" aria-hidden="true" />
            <p>Your doctor or reception will help you add your health history at your first visit. You can book a visit now.</p>
          </div>
          <Link href="/patient/appointments" className={PRIMARY}>Book a visit</Link>
          <form action={chooseOnboardingPath}>
            <RequestId />
            <Version state={state} />
            <button name="path" value="self_onboard" type="submit" className={`text-sm ${QUIET}`}>
              I&apos;d rather add my health history now
            </button>
          </form>
        </section>
      )}

      {!["desk", "waiting"].includes(step) && (
        <form action={finishLater} className="border-t border-line pt-4">
          <button type="submit" className={`inline-flex min-h-[36px] items-center py-2 text-sm ${QUIET}`}>Not now, take me to my home page</button>
        </form>
      )}
    </div>
  );
}
