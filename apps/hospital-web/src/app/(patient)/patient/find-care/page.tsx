import Link from "next/link";
import { URDU_ENABLED } from "./languages";
import {
  Baby, Bone, Brain, CloudRain, Droplets, Ear, Eye, Hand, HeartPulse, Languages, PhoneCall, ScanFace,
  ShieldAlert, Smile, Stethoscope, Thermometer, TriangleAlert, Utensils, Venus, Wind,
} from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { readCachedPatientContext } from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { shareSummary, startNavigation, submitDetails } from "./actions";

export const instant = false;

type Lang = "en" | "ur";
type Contact = { label: string; number: string; jurisdiction: string; source_url: string; accessed_on: string };
type Config = {
  ai_enabled: boolean;
  red_flags: { code: string; label: string; care_setting: string }[];
  categories: { key: string; label: string; icon: string; care_setting: "doctor" | "dentist" }[];
  questions: { id: string; label: string; answer_type: "single_choice" | "scale_0_10"; options: { value: string; label: string }[] }[];
  emergency_contacts: Contact[];
};
type Result = {
  urgency: "emergency" | "urgent_same_day" | "soon_within_week" | "routine" | "self_care_information";
  specialty_codes: { code: string; display: string; why: string }[];
  care_setting: string;
  reason_plain: string;
  fallback_used: boolean;
  review_status: "pending_clinical_review" | "approved";
};

const UUID_RE = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const ICONS: Record<string, typeof Thermometer> = {
  thermometer: Thermometer, heart_pulse: HeartPulse, wind: Wind, utensils: Utensils, hand: Hand, bone: Bone,
  brain: Brain, eye: Eye, ear: Ear, droplets: Droplets, venus: Venus, cloud_rain: CloudRain, baby: Baby,
  smile: Smile, scan_face: ScanFace,
};
const BTN = "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
const CONTROL = "min-h-11 w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
const OPTION = "flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2.5 text-sm text-ink has-[:checked]:border-accent-text has-[:checked]:bg-accent-surface";

// Page chrome. Clinical labels (warning signs, areas, questions) come translated from the database.
// Urdu strings are [PENDING CLINICAL REVIEW] like the rest of the navigator's wording.
const COPY = {
  en: {
    title: "Find the right care",
    subtitle: "Answer a few questions and we will suggest what kind of doctor or dentist to see, then help you book.",
    disclaimer: "This is guidance to help you choose the right kind of doctor. It is not a diagnosis.",
    pending: "Wumi's doctors are still reviewing this guide (pending clinical review).",
    flagsTitle: "First, check for warning signs",
    flagsHelp: "Tick any that are happening now. If you tick one, we will show you who to call.",
    none: "None of these are happening",
    next: "Continue",
    emergencyTitle: "Get emergency help now",
    emergencyBody: "Go to the nearest emergency department now, or call one of these numbers. Do not wait for an appointment.",
    emergencyOther: "If none of these numbers covers your area, go straight to the nearest hospital emergency department.",
    emergencyGeneral: "In an emergency, go straight to the nearest hospital emergency department.",
    call: "Call",
    source: "Number checked on the official page",
    areaTitle: "What is the problem about?",
    bodyGroup: "Body and health",
    teethGroup: "Teeth and mouth",
    questionsTitle: "A few questions",
    pregnantHint: "Only answer this for a girl or woman aged 13 or older.",
    ownWords: "Describe it in your own words (optional)",
    ownWordsHelp: "Up to 500 letters. Do not write names, CNIC or phone numbers.",
    useRecord: "Use the conditions already in my Wumi record to help",
    seeResult: "See my suggestion",
    resultTitle: "Our suggestion",
    findNear: (s: string) => `Find ${s} near you`,
    whyTitle: "Why",
    shareTitle: "Share this with your doctor (optional)",
    shareHelp: "Your doctor will see your answers and this suggestion, marked as reported by you. Nothing is shared unless you choose to.",
    shareButton: "Share with this visit",
    shared: "Shared. Your doctor will see it with your appointment.",
    noVisits: "No upcoming visits",
    noVisitsBody: "Book a visit first. You can come back here to share this summary with that doctor.",
    startAgain: "Start again",
    urgency: {
      urgent_same_day: ["See a doctor today", "If it gets worse, go to the nearest emergency department."],
      soon_within_week: ["Book a visit in the next few days", "If it gets worse, see a doctor sooner."],
      routine: ["Book a routine visit", "There is no need to rush, but do book a visit."],
      self_care_information: ["You can book a visit if you want a check", "If anything changes or worries you, book a visit."],
    },
    errors: {
      choose_one: "Tick a warning sign, or tick \"None of these are happening\".",
      choose_area: "Choose what the problem is about.",
      answer_all: "Please answer every question, then try again.",
    },
  },
  ur: {
    title: "صحیح علاج تلاش کریں",
    subtitle: "چند سوالوں کے جواب دیں، ہم بتائیں گے کہ کس قسم کے ڈاکٹر یا ڈینٹسٹ کو دکھائیں، پھر بکنگ میں مدد کریں گے۔",
    disclaimer: "یہ صحیح ڈاکٹر چننے میں مدد کے لیے رہنمائی ہے۔ یہ تشخیص نہیں ہے۔",
    pending: "وومی کے ڈاکٹر ابھی اس رہنمائی کا جائزہ لے رہے ہیں۔",
    flagsTitle: "پہلے خطرے کی علامات دیکھیں",
    flagsHelp: "جو ابھی ہو رہا ہو اس پر نشان لگائیں۔ نشان لگانے پر ہم بتائیں گے کہ کسے فون کریں۔",
    none: "ان میں سے کچھ نہیں ہو رہا",
    next: "آگے بڑھیں",
    emergencyTitle: "ابھی ایمرجنسی مدد لیں",
    emergencyBody: "ابھی قریبی ایمرجنسی میں جائیں، یا ان میں سے کسی نمبر پر فون کریں۔ اپوائنٹمنٹ کا انتظار نہ کریں۔",
    emergencyOther: "اگر ان میں سے کوئی نمبر آپ کے علاقے میں نہیں ہے تو سیدھا قریبی ہسپتال کی ایمرجنسی میں جائیں۔",
    emergencyGeneral: "ایمرجنسی میں سیدھا قریبی ہسپتال کی ایمرجنسی میں جائیں۔",
    call: "فون کریں",
    source: "نمبر سرکاری صفحے پر چیک کیا گیا",
    areaTitle: "مسئلہ کس بارے میں ہے؟",
    bodyGroup: "جسم اور صحت",
    teethGroup: "دانت اور منہ",
    questionsTitle: "چند سوال",
    pregnantHint: "یہ صرف 13 سال یا اس سے بڑی لڑکی یا خاتون کے لیے ہے۔",
    ownWords: "اپنے الفاظ میں بتائیں (اختیاری)",
    ownWordsHelp: "زیادہ سے زیادہ 500 حروف۔ نام، شناختی کارڈ یا فون نمبر نہ لکھیں۔",
    useRecord: "میرے وومی ریکارڈ میں موجود بیماریوں سے مدد لیں",
    seeResult: "میرا مشورہ دیکھیں",
    resultTitle: "ہمارا مشورہ",
    findNear: (s: string) => `اپنے قریب ${s} تلاش کریں`,
    whyTitle: "کیوں",
    shareTitle: "اپنے ڈاکٹر کے ساتھ شیئر کریں (اختیاری)",
    shareHelp: "آپ کا ڈاکٹر آپ کے جواب اور یہ مشورہ دیکھے گا، آپ کی طرف سے بتایا گیا۔ آپ کی مرضی کے بغیر کچھ شیئر نہیں ہوگا۔",
    shareButton: "اس وزٹ کے ساتھ شیئر کریں",
    shared: "شیئر ہو گیا۔ آپ کا ڈاکٹر اسے آپ کی اپوائنٹمنٹ کے ساتھ دیکھے گا۔",
    noVisits: "کوئی آنے والا وزٹ نہیں",
    noVisitsBody: "پہلے وزٹ بک کریں۔ پھر یہاں واپس آ کر یہ خلاصہ اس ڈاکٹر کے ساتھ شیئر کر سکتے ہیں۔",
    startAgain: "دوبارہ شروع کریں",
    urgency: {
      urgent_same_day: ["آج ہی ڈاکٹر کو دکھائیں", "اگر حالت بگڑے تو قریبی ایمرجنسی میں جائیں۔"],
      soon_within_week: ["اگلے چند دنوں میں وزٹ بک کریں", "اگر حالت بگڑے تو جلد ڈاکٹر کو دکھائیں۔"],
      routine: ["معمول کا وزٹ بک کریں", "جلدی کی ضرورت نہیں، لیکن وزٹ ضرور بک کریں۔"],
      self_care_information: ["اگر چیک کروانا چاہیں تو وزٹ بک کر سکتے ہیں", "اگر کچھ بدلے یا فکر ہو تو وزٹ بک کریں۔"],
    },
    errors: {
      choose_one: "کسی علامت پر نشان لگائیں، یا \"ان میں سے کچھ نہیں ہو رہا\" پر نشان لگائیں۔",
      choose_area: "بتائیں کہ مسئلہ کس بارے میں ہے۔",
      answer_all: "براہ کرم ہر سوال کا جواب دیں، پھر دوبارہ کوشش کریں۔",
    },
  },
} as const;

function Disclaimer({ t }: { t: (typeof COPY)[Lang] }) {
  return (
    <p className="flex items-start gap-2 text-xs text-ink-3">
      <Stethoscope className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {t.disclaimer}
    </p>
  );
}

function EmergencyScreen({ t, contacts }: { t: (typeof COPY)[Lang]; contacts: Contact[] }) {
  return (
    <section
      aria-labelledby="emergency-title"
      className="rounded-[var(--radius-lg)] border border-danger/45 bg-danger-surface p-5 text-danger"
    >
      <h2 id="emergency-title" className="flex items-center gap-2 text-lg font-semibold">
        <TriangleAlert className="h-5 w-5" aria-hidden="true" />
        {t.emergencyTitle}
      </h2>
      <p className="mt-2 text-sm font-medium leading-relaxed">{t.emergencyBody}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {contacts.map((c) => (
          <li key={`${c.number}-${c.jurisdiction}`} className="rounded-[var(--radius-md)] border border-danger/35 bg-raised p-3 text-ink">
            <a
              href={`tel:${c.number}`}
              className="flex min-h-11 items-center gap-2 text-base font-semibold text-danger underline-offset-2 hover:underline"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {t.call} {c.label}
              {/* "Rescue 1122" already carries its number; do not read it twice. */}
              {!c.label.includes(c.number) && <> · <span dir="ltr">{c.number}</span></>}
            </a>
            <p className="mt-1 text-xs text-ink-2">{c.jurisdiction}</p>
            <p className="mt-1 text-xs text-ink-3">
              {t.source}: <span dir="ltr">{new URL(c.source_url).hostname}</span>, {c.accessed_on}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs font-medium">{t.emergencyOther}</p>
    </section>
  );
}

export default async function FindCarePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; view?: string; s?: string; r?: string; err?: string; shared?: string }>;
}) {
  const sp = await searchParams;
  const lang: Lang = URDU_ENABLED && sp.lang === "ur" ? "ur" : "en";
  const t = COPY[lang];
  const supabase = await createServerSupabase();
  const { data: configData, error: configError } = await supabase.rpc("api_get_symptom_navigator_config", { p_locale: lang });
  const config = configData as Config | null;

  const sessionId = sp.s && UUID_RE.test(sp.s) ? sp.s : null;
  const resultId = sp.r && UUID_RE.test(sp.r) ? sp.r : null;
  const keep = (l: Lang) => {
    const q = new URLSearchParams({ lang: l });
    if (sp.view === "emergency") q.set("view", "emergency");
    if (sessionId) q.set("s", sessionId);
    if (resultId) q.set("r", resultId);
    return `/patient/find-care?${q.toString()}`;
  };
  const localErr = sp.err && Object.hasOwn(t.errors, sp.err) ? t.errors[sp.err as keyof typeof t.errors] : null;

  let result: Result | null = null;
  let resultError: string | null = null;
  if (sessionId && resultId) {
    // Replays the stored finalize response for this caller; a stranger's ids return session_not_found.
    const { data, error } = await supabase.rpc("api_finalize_symptom_navigation", { p_session_id: sessionId, p_request_id: resultId });
    if (error) resultError = error.message;
    else result = data as Result;
  }

  let upcoming: { id: string; start_time: string | null; description: string | null }[] = [];
  if (result && result.urgency !== "emergency") {
    const ctx = await readCachedPatientContext();
    if (ctx?.patient) {
      const { data } = await supabase
        .from("appointments")
        .select("id, start_time, description")
        .eq("patient_id", ctx.patient.id)
        .in("status", ["booked", "pending", "arrived"])
        .gte("start_time", new Date().toISOString())
        .order("start_time", { ascending: true })
        .limit(10);
      upcoming = data ?? [];
    }
  }

  const doctorCats = config?.categories.filter((c) => c.care_setting === "doctor") ?? [];
  const dentistCats = config?.categories.filter((c) => c.care_setting === "dentist") ?? [];

  return (
    <div lang={lang} dir={lang === "ur" ? "rtl" : "ltr"} className="space-y-6">
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={URDU_ENABLED && (
          <Link
            href={keep(lang === "ur" ? "en" : "ur")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line px-3 py-2 text-sm font-semibold text-ink-2 hover:text-ink"
          >
            <Languages className="h-4 w-4" aria-hidden="true" />
            {lang === "ur" ? "English" : "اردو"}
          </Link>
        )}
      />

      {localErr && <Banner tone="warn">{localErr}</Banner>}
      {sp.err && !localErr && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {(configError || !config) && (
        <Banner tone="danger">
          {refusal(configError?.message)} {t.emergencyGeneral}
        </Banner>
      )}

      {config && (sp.view === "emergency" || result?.urgency === "emergency") && (
        <MotionEnter>
          <EmergencyScreen t={t} contacts={config.emergency_contacts} />
        </MotionEnter>
      )}

      {config && sp.view !== "emergency" && !sessionId && (
        <SectionCard title={t.flagsTitle} description={t.flagsHelp}>
          <form action={startNavigation} className="space-y-4">
            <input type="hidden" name="lang" value={lang} />
            <fieldset className="space-y-2">
              <legend className="sr-only">{t.flagsTitle}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {config.red_flags.map((f) => (
                  <label key={f.code} className={OPTION}>
                    <input type="checkbox" name="redFlags" value={f.code} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent-text)]" />
                    <span>{f.label}</span>
                  </label>
                ))}
              </div>
              <label className={`${OPTION} mt-3`}>
                <input type="checkbox" name="noneOfThese" value="1" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent-text)]" />
                <span className="font-semibold">{t.none}</span>
              </label>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs text-danger">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {t.emergencyGeneral}
              </p>
              <SubmitButton className={BTN}>{t.next}</SubmitButton>
            </div>
          </form>
        </SectionCard>
      )}

      {config && sessionId && !resultId && (
        <form action={submitDetails} className="space-y-6">
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <SectionCard title={t.areaTitle}>
            {[{ label: t.bodyGroup, items: doctorCats }, { label: t.teethGroup, items: dentistCats }].map((group) => (
              <fieldset key={group.label} className="mb-5 last:mb-0">
                <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-2">{group.label}</legend>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((c) => {
                    const Icon = ICONS[c.icon] ?? Stethoscope;
                    return (
                      <label key={c.key} className={OPTION}>
                        <input type="radio" name="category" value={c.key} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent-text)]" />
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                        <span>{c.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </SectionCard>

          <SectionCard title={t.questionsTitle}>
            <div className="grid gap-4 sm:grid-cols-2">
              {config.questions.map((q) => (
                <label key={q.id} className="grid gap-1.5 text-sm font-medium text-ink-2">
                  {q.label}
                  {q.id === "pregnant" && <span className="text-xs font-normal text-ink-3">{t.pregnantHint}</span>}
                  <select name={q.id} defaultValue="" className={CONTROL}>
                    <option value="">—</option>
                    {q.answer_type === "scale_0_10"
                      ? Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)
                      : q.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {config.ai_enabled && (
              <div className="mt-5 space-y-3">
                <label className="grid gap-1.5 text-sm font-medium text-ink-2">
                  {t.ownWords}
                  <span id="own-words-help" className="text-xs font-normal text-ink-3">{t.ownWordsHelp}</span>
                  <textarea name="complaint" maxLength={500} rows={3} aria-describedby="own-words-help" className={CONTROL} />
                </label>
                <label className={OPTION}>
                  <input type="checkbox" name="useMyRecord" value="1" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent-text)]" />
                  <span>{t.useRecord}</span>
                </label>
              </div>
            )}
          </SectionCard>

          {/* The page's own disclaimer follows the form; a second one here read twice. */}
          <SubmitButton className={BTN}>{t.seeResult}</SubmitButton>
        </form>
      )}

      {resultError && (
        <EmptyState title={t.startAgain} description={refusal(resultError)} actionHref={`/patient/find-care?lang=${lang}`} actionLabel={t.startAgain} />
      )}

      {result && result.urgency !== "emergency" && (
        <MotionEnter>
          <div className="space-y-6">
            <SectionCard title={t.resultTitle}>
              <div className="space-y-4">
                <div>
                  <p className="text-lg font-semibold text-ink">{t.urgency[result.urgency][0]}</p>
                  <p className="mt-1 text-sm text-ink-2">{t.urgency[result.urgency][1]}</p>
                </div>
                {/* AIS-02: model-derived text is rendered as plain text only. */}
                <p className="text-sm text-ink-2">{result.reason_plain}</p>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {result.specialty_codes.map((s) => (
                    <li key={s.code} className="rounded-[var(--radius-md)] border border-line bg-sunken p-4">
                      <p className="text-base font-semibold text-ink">{s.display}</p>
                      <p className="mt-1 text-xs text-ink-3">
                        <span className="font-semibold">{t.whyTitle}: </span>
                        {s.why}
                      </p>
                      <Link
                        href={`/find-care/${encodeURIComponent(s.code)}${result.care_setting === "dentist" ? "?kind=dentist" : ""}`}
                        className={`${BTN} mt-3`}
                      >
                        {t.findNear(s.display)}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Disclaimer t={t} />
                {result.review_status === "pending_clinical_review" && <p className="text-xs text-ink-3">{t.pending}</p>}
              </div>
            </SectionCard>

            <SectionCard title={t.shareTitle} description={t.shareHelp}>
              {sp.shared === "1" ? (
                <Banner tone="success">{t.shared}</Banner>
              ) : upcoming.length === 0 ? (
                <EmptyState title={t.noVisits} description={t.noVisitsBody} />
              ) : (
                <form action={shareSummary} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="sessionId" value={sessionId ?? ""} />
                  <input type="hidden" name="resultId" value={resultId ?? ""} />
                  <label className="grid min-w-64 flex-1 gap-1.5 text-sm font-medium text-ink-2">
                    {t.shareTitle}
                    <select name="appointmentId" required className={CONTROL}>
                      {upcoming.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.start_time
                            ? new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-PK", {
                                dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi",
                              }).format(new Date(a.start_time))
                            : "—"}
                          {a.description ? ` · ${a.description}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <SubmitButton className={BTN}>{t.shareButton}</SubmitButton>
                </form>
              )}
            </SectionCard>
          </div>
        </MotionEnter>
      )}

      {(sp.view === "emergency" || result) && (
        <Link href={`/patient/find-care?lang=${lang}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline">
          {t.startAgain}
        </Link>
      )}
      {!result && <Disclaimer t={t} />}
    </div>
  );
}
