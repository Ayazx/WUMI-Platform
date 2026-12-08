import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarClock, GraduationCap, Languages, MapPin, Stethoscope } from "lucide-react";
import type { PractitionerProfile } from "@/lib/public-directory.mjs";
import { formatFee, jsonLdText, listingPath, MODE_LABEL, practitionerJsonLd, SLUG } from "@/lib/public-directory.mjs";
import { callPublicDirectory, DIRECTORY_BASE_URL } from "@/lib/public-directory-server";
import { Initials, PmdcBadge, photoSrc } from "./listing-card";
import { DirectoryComingSoon, PublicShell } from "./public-shell";

type Slots = { days: { date: string; slots: { start: string; end: string }[] }[] };

const TIME = new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", hour: "numeric", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-PK", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const pkToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

export async function loadPractitioner(slug: string) {
  if (!SLUG.test(slug)) return { data: null, code: "listing_not_found" } as const;
  return callPublicDirectory<PractitionerProfile>("api_public_get_practitioner", { p_slug: slug });
}

export async function practitionerMetadata(slug: string): Promise<Metadata> {
  // Metadata renders before the page body, so it needs its own request-time marker (D15).
  await connection();
  const res = await loadPractitioner(slug);
  if (!res.data) return { robots: { index: false, follow: false } };
  const p = res.data;
  const url = DIRECTORY_BASE_URL + listingPath(p.kind, p.slug);
  const name = [p.title, p.display_name].filter(Boolean).join(" ");
  const what = p.specialties.map((s) => s.display).join(", ");
  const image = photoSrc(p.photo_url);
  return {
    title: { absolute: `${name}${what ? `, ${what}` : ""} · Wumi Health` },
    description: `${name}${what ? `, ${what}` : ""}${p.city ? ` in ${p.city}` : ""}. PMDC registration checked by Wumi. See open times and book.`,
    alternates: { canonical: url },
    openGraph: { title: name, description: what || undefined, url, siteName: "Wumi Health", type: "profile", images: image ? [image] : ["/apple-touch-icon.png"] },
  };
}

/** Shared by /doctors/[slug] and /dentists/[slug]; the wrong prefix redirects to the canonical one. */
export async function PractitionerPage({ slug, routeKind }: { slug: string; routeKind: "doctor" | "dentist" }) {
  const res = await loadPractitioner(slug);
  if (res.code === "feature_disabled") return <PublicShell><DirectoryComingSoon /></PublicShell>;
  if (!res.data) notFound();
  const p = res.data;
  if (p.kind !== routeKind) permanentRedirect(listingPath(p.kind, p.slug) ?? "/find-care");

  const facilities = p.booking.facilities;
  const first = facilities[0] ?? null;
  const today = pkToday();
  const slots = first
    ? await callPublicDirectory<Slots>("api_public_get_slots", {
        p_practitioner_id: p.booking.practitioner_id, p_facility_id: first.id, p_from: today, p_to: addDays(today, 6),
      })
    : null;
  const openDays = (slots?.data?.days ?? []).filter((d) => d.slots.length > 0);
  const name = [p.title, p.display_name].filter(Boolean).join(" ");
  const fee = formatFee(p.fee);
  const photo = photoSrc(p.photo_url);
  const bookHref = (facilityId: string) => `/patient/book/${p.slug}?facility=${encodeURIComponent(facilities.find((f) => f.id === facilityId)?.slug ?? facilityId)}`;

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(practitionerJsonLd({ ...p, photo_url: photo }, DIRECTORY_BASE_URL)) }} />
      <Link href="/find-care" className="mb-5 inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-tide">← Back to search</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <article className="min-w-0 space-y-6">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- public bucket image
              <img src={photo} alt={`Photo of ${name}`} width={96} height={96} className="h-24 w-24 shrink-0 rounded-full object-cover" />
            ) : <Initials name={p.display_name} size="lg" />}
            <div className="min-w-0">
              <h1>{name}</h1>
              <p className="mt-1 text-ink-2">{p.specialties.map((s) => s.display).join(", ") || (p.kind === "dentist" ? "Dentist" : "Doctor")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <PmdcBadge verification={p.verification} />
                {p.practice_label === "solo_practice" ? <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-2">Solo practice</span> : null}
              </div>
              {p.verification ? (
                <p className="mt-2 text-xs text-ink-3">
                  You can check this registration yourself on the{" "}
                  <a href="https://www.pmdc.pk" rel="noopener noreferrer" target="_blank" className="underline hover:text-tide">PMDC website</a>.
                </p>
              ) : null}
            </div>
          </header>

          <dl className="grid gap-4 rounded-[var(--radius-md)] border border-line bg-raised p-5 text-sm sm:grid-cols-2">
            {p.practice_name || p.city ? (
              <div><dt className="flex items-center gap-1.5 text-xs text-ink-3"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />Practice</dt>
                <dd className="mt-1 text-ink">{[p.practice_name, [p.area, p.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</dd></div>
            ) : null}
            <div><dt className="flex items-center gap-1.5 text-xs text-ink-3"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />Visits</dt>
              <dd className="mt-1 text-ink">{p.consultation_modes.map((m) => MODE_LABEL[m] ?? m).join(", ") || "In person"}</dd></div>
            {fee ? <div><dt className="text-xs text-ink-3">Consultation fee</dt><dd className="mt-1 text-ink">{fee}</dd></div> : null}
            {p.languages.length ? (
              <div><dt className="flex items-center gap-1.5 text-xs text-ink-3"><Languages className="h-3.5 w-3.5" aria-hidden="true" />Languages</dt>
                <dd className="mt-1 text-ink">{p.languages.join(", ")}</dd></div>
            ) : null}
            {p.years_in_practice != null ? <div><dt className="text-xs text-ink-3">Years in practice</dt><dd className="mt-1 text-ink">{p.years_in_practice}</dd></div> : null}
          </dl>

          {p.bio ? (
            <section aria-labelledby="about"><h2 id="about" className="text-base font-semibold">About</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-2">{p.bio}</p></section>
          ) : null}

          {p.qualifications.length ? (
            <section aria-labelledby="quals"><h2 id="quals" className="flex items-center gap-2 text-base font-semibold"><GraduationCap className="h-4 w-4" aria-hidden="true" />Qualifications</h2>
              <ul className="mt-2 space-y-1 text-sm text-ink-2">
                {p.qualifications.map((q, i) => <li key={i}>{[q.degree, q.institution, q.year].filter(Boolean).join(", ")}</li>)}
              </ul></section>
          ) : null}

          {p.affiliations.length ? (
            <section aria-labelledby="places"><h2 id="places" className="text-base font-semibold">Also sees patients at</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {p.affiliations.map((a) => (
                  <li key={a.slug}><Link className="inline-flex min-h-11 items-center text-ink-2 underline hover:text-tide" href={listingPath(a.kind, a.slug) ?? "/find-care"}>{a.name}</Link>
                    {a.city ? <span className="text-ink-3"> · {[a.area, a.city].filter(Boolean).join(", ")}</span> : null}</li>
                ))}
              </ul></section>
          ) : null}
        </article>

        <aside aria-labelledby="book" className="h-fit rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] lg:sticky lg:top-24">
          <h2 id="book" className="flex items-center gap-2 text-base font-semibold"><CalendarClock className="h-4 w-4" aria-hidden="true" />Open times</h2>
          {first ? <p className="mt-1 text-xs text-ink-3">At {first.name}{first.city ? `, ${first.city}` : ""}. Times are Pakistan time.</p> : null}
          {openDays.length ? (
            <ul className="mt-3 space-y-3">
              {openDays.slice(0, 4).map((d) => (
                <li key={d.date}>
                  <p className="text-xs font-medium text-ink-2">{DAY.format(new Date(d.date + "T00:00:00Z"))}</p>
                  <p className="mt-1 text-sm text-ink">
                    {d.slots.slice(0, 5).map((s) => TIME.format(new Date(s.start))).join(" · ")}
                    {d.slots.length > 5 ? ` and ${d.slots.length - 5} more` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-2">No open times in the next week. You can still sign in and check later dates.</p>
          )}
          {facilities.length ? (
            <div className="mt-5 space-y-2">
              {facilities.map((f, i) => (
                <Link key={f.id} href={bookHref(f.id)}
                  className={i === 0
                    ? "flex min-h-12 w-full items-center justify-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
                    : "flex min-h-11 w-full items-center justify-center rounded-full border border-line-strong px-5 text-sm font-medium text-ink hover:border-tide"}>
                  Book at {f.name}
                </Link>
              ))}
              <p className="text-xs text-ink-3">You will sign in or create a free account, then pick a time.</p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-ink-2">Online booking is not open yet for this doctor.</p>
          )}
        </aside>
      </div>
    </PublicShell>
  );
}
