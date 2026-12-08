import { Initials } from "@/app/(public)/find-care/_components/listing-card";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  formatQualifications,
  isSetupStep,
  PROVINCES,
  SETUP_STEPS,
  WEEKDAYS,
  type Qualification,
  type SetupStepKey,
} from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  saveFeeAndModes,
  saveHours,
  savePractice,
  saveProfile,
  saveServices,
  submitForPublication,
} from "../actions";
import { readBookableSpecialties, readOnboarding, VERIFIED_STATES } from "../data";
import { UploadField } from "../upload-field";

export const instant = false;

type Profile = {
  display_name: string | null;
  title: string | null;
  gender: string | null;
  photo_path: string | null;
  bio: string | null;
  languages: string[] | null;
  years_in_practice: number | null;
  qualifications: Qualification[] | null;
  consultation_modes: string[] | null;
  fee_minor: number | null;
  show_fee: boolean | null;
  fee_hidden_reason: string | null;
  services: string[] | null;
  publish_status: string;
  slug: string | null;
};
type Facility = {
  name: string | null;
  booking_mode: string | null;
  address: { line1?: string; area?: string; city?: string; province?: string; map_pin?: { lat: number; lng: number } | null } | null;
};
type WeeklyRow = { id: string; weekday: number; starts_at_local: string; ends_at_local: string; slot_minutes: number; active: boolean };

const field =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink outline-none focus:border-accent-ink";
const label = "mb-1.5 block text-xs font-medium text-ink-2";
const button =
  "rounded-[var(--radius-sm)] bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover disabled:opacity-50";
const MODES = [
  { value: "in_person", label: "In person at my practice" },
  { value: "video", label: "Video consultation" },
  { value: "audio", label: "Audio call" },
];
const TITLES = ["Dr.", "Prof. Dr.", "Assoc. Prof. Dr.", "Asst. Prof. Dr."];
const rupees = (minor: number | null) => (minor == null ? "" : String(minor / 100));

export default async function PracticeSetupStepPage({
  params,
  searchParams,
}: {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ step }, sp] = await Promise.all([params, searchParams]);
  if (!isSetupStep(step)) notFound();
  const supabase = await createServerSupabase();
  const { data, error } = await readOnboarding(supabase);
  if (error || !data) {
    return <Banner tone="warn">{refusal(error)}</Banner>;
  }
  if (!VERIFIED_STATES.has(data.status) || !data.practice) redirect("/practice/setup");

  const { practitioner_id, facility_id } = data.practice;
  const [profileRes, facilityRes, catalogue] = await Promise.all([
    supabase.from("practitioner_profiles").select("*").eq("practitioner_id", practitioner_id).maybeSingle(),
    supabase.from("facilities").select("name, address, booking_mode").eq("id", facility_id).maybeSingle(),
    readBookableSpecialties(supabase),
  ]);
  const profile = (profileRes.data ?? null) as Profile | null;
  const facility = (facilityRes.data ?? null) as Facility | null;
  const index = SETUP_STEPS.findIndex((s) => s.key === step);
  const nextStep: SetupStepKey | undefined = SETUP_STEPS[index + 1]?.key;
  const meta = SETUP_STEPS[index];
  const hidden = (
    <>
      <input type="hidden" name="requestId" value={crypto.randomUUID()} />
      <input type="hidden" name="baseVersion" value={data.profile_version ?? ""} />
    </>
  );

  let body: React.ReactNode = null;
  switch (step) {
    case "practice": {
      const a = facility?.address ?? {};
      body = (
        <form action={savePractice} className="grid gap-4 sm:grid-cols-2">
          {hidden}
          <div className="sm:col-span-2">
            <label htmlFor="pname" className={label}>Practice name, as patients will see it</label>
            <input id="pname" name="practice_name" required minLength={3} maxLength={120} defaultValue={facility?.name ?? ""} className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="line1" className={label}>Street address</label>
            <input id="line1" name="line1" required minLength={3} maxLength={160} defaultValue={a.line1 ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="area" className={label}>Area or sector</label>
            <input id="area" name="area" maxLength={80} defaultValue={a.area ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="city" className={label}>City</label>
            <input id="city" name="city" required minLength={2} maxLength={60} defaultValue={a.city ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="province" className={label}>Province or territory</label>
            <select id="province" name="province" required defaultValue={a.province ?? ""} className={field}>
              <option value="" disabled>Choose</option>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="booking" className={label}>How patients see you</label>
            <select id="booking" name="booking_mode" defaultValue={facility?.booking_mode ?? "appointments"} className={field}>
              <option value="appointments">Appointments only</option>
              <option value="token">Walk-in tokens only</option>
              <option value="both">Appointments and walk-in tokens</option>
            </select>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className={label}>Map pin (optional)</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <input aria-label="Latitude" name="map_lat" inputMode="decimal" placeholder="Latitude, e.g. 31.5204" defaultValue={a.map_pin?.lat ?? ""} className={field} />
              <input aria-label="Longitude" name="map_lng" inputMode="decimal" placeholder="Longitude, e.g. 74.3587" defaultValue={a.map_pin?.lng ?? ""} className={field} />
            </div>
          </fieldset>
          <div className="sm:col-span-2"><SubmitButton className={button}>Save practice</SubmitButton></div>
        </form>
      );
      break;
    }
    case "hours": {
      const editor = await supabase.rpc("api_get_availability_editor", { p_practitioner_id: practitioner_id, p_organization_id: facility_id });
      const weekly = ((editor.data as { weekly?: WeeklyRow[] } | null)?.weekly ?? []) as WeeklyRow[];
      // shortcut: one window per weekday here; extra windows (e.g. a split day) stay as they are and are edited in the Wumi app.
      const first = (weekday: number) => weekly.find((r) => r.weekday === weekday);
      const extra = weekly.length > new Set(weekly.map((r) => r.weekday)).size;
      body = (
        <form action={saveHours} className="space-y-4">
          {hidden}
          {editor.error && <Banner tone="warn">{refusal(editor.error.message)}</Banner>}
          {extra && <p className="text-sm text-ink-3">Some days have more than one session. Only the first session of each day is shown here; the others are kept.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs text-ink-3">
                  <th scope="col" className="py-2 text-start">Day</th>
                  <th scope="col" className="py-2 text-start">Open</th>
                  <th scope="col" className="py-2 text-start">From</th>
                  <th scope="col" className="py-2 text-start">To</th>
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((name, weekday) => {
                  const row = first(weekday);
                  return (
                    <tr key={name} className="border-t border-line">
                      <th scope="row" className="py-2 text-start font-medium text-ink-2">{name}</th>
                      <td className="py-2">
                        <input type="checkbox" name={`day_${weekday}_open`} aria-label={`Open on ${name}`} defaultChecked={row?.active ?? false} />
                        <input type="hidden" name={`day_${weekday}_id`} value={row?.id ?? ""} />
                      </td>
                      <td className="py-2 pe-2"><input type="time" aria-label={`${name} opens`} name={`day_${weekday}_starts`} defaultValue={row?.starts_at_local ?? "17:00"} className={field} /></td>
                      <td className="py-2"><input type="time" aria-label={`${name} closes`} name={`day_${weekday}_ends`} defaultValue={row?.ends_at_local ?? "21:00"} className={field} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="max-w-xs">
            <label htmlFor="slot" className={label}>Minutes per appointment</label>
            <input id="slot" name="slot_minutes" type="number" min={5} max={240} required defaultValue={weekly[0]?.slot_minutes ?? 15} className={field} />
          </div>
          <SubmitButton className={button}>Save hours</SubmitButton>
        </form>
      );
      break;
    }
    case "fee_and_modes": {
      const modes = new Set(profile?.consultation_modes ?? []);
      body = (
        <form action={saveFeeAndModes} className="space-y-5">
          {hidden}
          <fieldset>
            <legend className={label}>How you consult</legend>
            <div className="space-y-2">
              {MODES.map((m) => (
                <label key={m.value} className="flex items-center gap-2 text-sm text-ink-2">
                  <input type="checkbox" name="consultation_modes" value={m.value} defaultChecked={modes.has(m.value)} /> {m.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="max-w-xs">
            <label htmlFor="fee" className={label}>Consultation fee (PKR)</label>
            <input id="fee" name="fee" inputMode="decimal" defaultValue={rupees(profile?.fee_minor ?? null)} className={field} />
          </div>
          <fieldset>
            <legend className={label}>Show the fee on your public profile?</legend>
            <label className="me-4 inline-flex items-center gap-2 text-sm text-ink-2">
              <input type="radio" name="show_fee" value="yes" defaultChecked={profile?.show_fee !== false} /> Yes
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-ink-2">
              <input type="radio" name="show_fee" value="no" defaultChecked={profile?.show_fee === false} /> No
            </label>
          </fieldset>
          <div>
            <label htmlFor="feereason" className={label}>If hidden, what patients should know instead</label>
            <input id="feereason" name="fee_hidden_reason" maxLength={160} placeholder="For example: fee depends on the procedure" defaultValue={profile?.fee_hidden_reason ?? ""} className={field} />
          </div>
          <SubmitButton className={button}>Save fee and modes</SubmitButton>
        </form>
      );
      break;
    }
    case "services": {
      body = (
        <form action={saveServices} className="space-y-4">
          {hidden}
          <div>
            <label htmlFor="services" className={label}>Services you offer, one per line (up to 30)</label>
            <textarea
              id="services"
              name="services"
              rows={8}
              defaultValue={(profile?.services ?? []).join("\n")}
              placeholder={data.practice_type === "dental" ? "Braces and aligners\nRoot canal treatment\nScaling and polishing" : "Echocardiography\nECG\nHeart failure follow-up"}
              className={field}
            />
            <p className="mt-1 text-xs text-ink-3">Describe services plainly. Words like &ldquo;best&rdquo; or &ldquo;guaranteed&rdquo; are not allowed under PMDC rules.</p>
          </div>
          <SubmitButton className={button}>Save services</SubmitButton>
        </form>
      );
      break;
    }
    case "profile": {
      body = (
        <form action={saveProfile} className="grid gap-4 sm:grid-cols-2">
          {hidden}
          <div>
            <label htmlFor="title" className={label}>Title</label>
            <select id="title" name="title" defaultValue={profile?.title ?? "Dr."} className={field}>
              {TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="dname" className={label}>Name shown to patients</label>
            <input id="dname" name="display_name" required defaultValue={profile?.display_name ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="gender" className={label}>Gender (patients can filter by it)</label>
            <select id="gender" name="gender" defaultValue={profile?.gender ?? "prefer_not_to_say"} className={field}>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </div>
          <div>
            <label htmlFor="years" className={label}>Years in practice</label>
            <input id="years" name="years_in_practice" type="number" min={0} max={70} defaultValue={profile?.years_in_practice ?? ""} className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="langs" className={label}>Languages you consult in (comma separated)</label>
            <input id="langs" name="languages" required defaultValue={(profile?.languages ?? []).join(", ")} placeholder="Urdu, English, Punjabi" className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="bio" className={label}>About you (up to 1,200 characters)</label>
            <textarea id="bio" name="bio" rows={6} maxLength={1200} required defaultValue={profile?.bio ?? ""} className={field} />
            <p className="mt-1 text-xs text-ink-3">PMDC rules: no superlatives, success rates, comparisons or testimonials.</p>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="quals" className={label}>Qualifications, one per line: degree, institution, year</label>
            <textarea id="quals" name="qualifications" rows={3} defaultValue={formatQualifications(profile?.qualifications)} placeholder="FCPS Cardiology, CPSP, 2015" className={field} />
          </div>
          <div className="sm:col-span-2">
            <UploadField
              kind="profile_photo"
              name="photo_path"
              resultKey="path"
              accept="image/jpeg,image/png,image/webp"
              label={profile?.photo_path ? "Replace your photo" : "Your photo"}
              hint="A clear, professional head-and-shoulders photo. JPEG, PNG or WebP up to 5 MB."
            />
          </div>
          <div className="sm:col-span-2"><SubmitButton className={button}>Save profile</SubmitButton></div>
        </form>
      );
      break;
    }
    case "preview": {
      const names = new Map(catalogue.map((s) => [s.code, s.display]));
      const photo = profile?.photo_path ? supabase.storage.from("directory-public").getPublicUrl(profile.photo_path).data.publicUrl : null;
      const a = facility?.address;
      body = (
        <article aria-label="Public profile preview" className="space-y-4">
          <div className="flex items-start gap-4">
            {photo ? (
              <Image src={photo} alt="" width={96} height={96} unoptimized className="size-24 rounded-[var(--radius-md)] object-cover" />
            ) : (
              <Initials name={profile?.display_name ?? ""} size="lg" />
            )}
            <div>
              <h2 className="text-xl font-semibold text-ink">{profile?.title} {profile?.display_name}</h2>
              <p className="text-sm text-ink-2">{(data.specialty_codes ?? []).map((c) => names.get(c) ?? c).join(" · ")}</p>
              <p className="mt-1 text-xs font-medium text-accent-ink">PMDC verified · Solo practice</p>
            </div>
          </div>
          {profile?.bio && <p className="whitespace-pre-line text-sm text-ink-2">{profile.bio}</p>}
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-ink-3">Practice</dt><dd className="text-ink-2">{facility?.name}{a?.line1 ? `, ${a.line1}` : ""}{a?.area ? `, ${a.area}` : ""}{a?.city ? `, ${a.city}` : ""}</dd></div>
            <div><dt className="text-xs text-ink-3">Languages</dt><dd className="text-ink-2">{(profile?.languages ?? []).join(", ") || "—"}</dd></div>
            <div><dt className="text-xs text-ink-3">Consultation</dt><dd className="text-ink-2">{(profile?.consultation_modes ?? []).map((m) => MODES.find((x) => x.value === m)?.label ?? m).join(", ") || "—"}</dd></div>
            <div><dt className="text-xs text-ink-3">Fee</dt><dd className="text-ink-2">{profile?.show_fee === false ? profile.fee_hidden_reason : profile?.fee_minor != null ? `PKR ${(profile.fee_minor / 100).toLocaleString("en-PK")}` : "—"}</dd></div>
          </dl>
          {(profile?.services ?? []).length > 0 && (
            <div>
              <h3 className="text-xs text-ink-3">Services</h3>
              <ul className="mt-1 list-disc ps-5 text-sm text-ink-2">{profile!.services!.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
          <p className="text-xs text-ink-3">This is how patients will see you once your profile is published.</p>
        </article>
      );
      break;
    }
    case "publish": {
      const missing = data.setup_checklist.filter((c) => !c.done && c.key !== "publish");
      const status = data.profile_publish_status ?? "draft";
      body = (
        <div className="space-y-4">
          <p className="text-sm text-ink-2">Profile status: <strong>{status.replace(/_/g, " ")}</strong></p>
          {missing.length > 0 && (
            <div className="text-sm text-ink-2">
              <p>Finish these first:</p>
              <ul className="mt-1 list-disc ps-5">
                {missing.map((m) => (
                  <li key={m.key}><Link className="text-accent-ink hover:underline" href={`/practice/setup/${m.key}`}>{SETUP_STEPS.find((s) => s.key === m.key)?.label ?? m.key}</Link></li>
                ))}
              </ul>
            </div>
          )}
          {status === "pending_review" ? (
            <p className="text-sm text-ink-2">Your profile is waiting for a Wumi moderator. You will see it as published here once it is live.</p>
          ) : status === "published" ? (
            <p className="text-sm text-ink-2">Your profile is live. If you change your profile, practice details or fees, your listing leaves the public directory until a Wumi moderator approves the change.</p>
          ) : (
            <form action={submitForPublication}>
              <input type="hidden" name="requestId" value={crypto.randomUUID()} />
              <SubmitButton className={button} disabled={missing.length > 0 || data.status !== "approved"}>Send my profile for publication</SubmitButton>
            </form>
          )}
        </div>
      );
      break;
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader kicker={`Practice setup · step ${index + 1} of ${SETUP_STEPS.length}`} title={meta.label} backHref="/practice/setup" backLabel="Setup checklist" />
      {data.status !== "approved" && <Banner tone="warn">{refusal("practitioner_not_verified")}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "saved" && (
        <Banner>
          {profile?.publish_status === "pending_review"
            ? "Saved. Your listing is off the public directory until a Wumi moderator approves this change."
            : "Saved."}
        </Banner>
      )}
      {sp.ok === "submitted" && <Banner>Sent for publication. A Wumi moderator will review your profile.</Banner>}
      {profileRes.error && <Banner tone="warn">{refusal(profileRes.error.message)}</Banner>}
      {profile?.publish_status === "published" && (["practice", "fee_and_modes", "services", "profile"] as string[]).includes(meta.key) && !sp.ok && (
        <Banner tone="warn">Your listing is live. Saving a change here takes it off the public directory until a Wumi moderator approves the change.</Banner>
      )}
      <SectionCard>{body}</SectionCard>
      {nextStep && (
        <Link href={`/practice/setup/${nextStep}`} className="text-sm font-medium text-accent-ink hover:underline">
          Next: {SETUP_STEPS[index + 1].label}
        </Link>
      )}
    </div>
  );
}
