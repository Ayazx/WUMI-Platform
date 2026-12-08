import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Clock, MapPin, Phone } from "lucide-react";
import type { FacilityProfile } from "@/lib/public-directory.mjs";
import { DAY_KEYS, DAY_LABEL, facilityJsonLd, jsonLdText, listingPath, SLUG } from "@/lib/public-directory.mjs";
import { callPublicDirectory, DIRECTORY_BASE_URL } from "@/lib/public-directory-server";
import { ListingCard, photoSrc } from "./listing-card";
import { DirectoryComingSoon, PublicShell } from "./public-shell";

export async function loadFacility(slug: string) {
  if (!SLUG.test(slug)) return { data: null, code: "listing_not_found" } as const;
  return callPublicDirectory<FacilityProfile>("api_public_get_facility", { p_slug: slug });
}

export async function facilityMetadata(slug: string): Promise<Metadata> {
  // Metadata renders before the page body, so it needs its own request-time marker (D15).
  await connection();
  const res = await loadFacility(slug);
  if (!res.data) return { robots: { index: false, follow: false } };
  const f = res.data;
  const url = DIRECTORY_BASE_URL + listingPath(f.kind, f.slug);
  const place = [f.address.area, f.address.city].filter(Boolean).join(", ");
  const image = photoSrc(f.photos[0]);
  return {
    title: { absolute: `${f.name}${place ? `, ${place}` : ""} · Wumi Health` },
    description: f.description?.slice(0, 160) || `${f.name}${place ? ` in ${place}` : ""}. Licence checked by Wumi. See doctors and book.`,
    alternates: { canonical: url },
    openGraph: { title: f.name, url, siteName: "Wumi Health", type: "website", images: image ? [image] : ["/apple-touch-icon.png"] },
  };
}

/** Shared by /clinics/[slug] and /hospitals/[slug]; the wrong prefix redirects to the canonical one. */
export async function FacilityPage({ slug, routeKind }: { slug: string; routeKind: "clinic" | "hospital" }) {
  const res = await loadFacility(slug);
  if (res.code === "feature_disabled") return <PublicShell><DirectoryComingSoon /></PublicShell>;
  if (!res.data) notFound();
  const f = res.data;
  if (f.kind !== routeKind) permanentRedirect(listingPath(f.kind, f.slug) ?? "/find-care");

  const photos = f.photos.map(photoSrc).filter((u): u is string => Boolean(u));
  const place = [f.address.area, f.address.city, f.address.province].filter(Boolean).join(", ");
  const days = DAY_KEYS.filter((d) => f.hours[d]?.length);
  const mapHref = f.map_pin ? `https://www.openstreetmap.org/?mlat=${f.map_pin.lat}&mlon=${f.map_pin.lng}#map=17/${f.map_pin.lat}/${f.map_pin.lng}` : null;

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(facilityJsonLd({ ...f, photos }, DIRECTORY_BASE_URL)) }} />
      <Link href="/find-care" className="mb-5 inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-tide">← Back to search</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <article className="min-w-0 space-y-6">
          <header>
            <p className="font-mono text-xs font-medium uppercase tracking-[.1em] text-tide">{f.kind === "hospital" ? "Hospital" : "Clinic"}</p>
            <h1 className="mt-2">{f.name}</h1>
            {place ? <p className="mt-1 flex items-center gap-1.5 text-ink-2"><MapPin className="h-4 w-4" aria-hidden="true" />{place}</p> : null}
            <p className="mt-2 text-xs text-ink-3">Wumi checked this {f.kind === "hospital" ? "hospital" : "clinic"}&apos;s licence before listing it.</p>
          </header>

          {photos.length ? (
            <ul className="flex gap-3 overflow-x-auto pb-1" aria-label="Photos">
              {photos.map((src, i) => (
                <li key={src} className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- public bucket image */}
                  <img src={src} alt={`${f.name}, photo ${i + 1} of ${photos.length}`} width={240} height={160} className="h-40 w-60 rounded-[var(--radius-md)] object-cover" />
                </li>
              ))}
            </ul>
          ) : null}

          {f.description ? (
            <section aria-labelledby="about"><h2 id="about" className="text-base font-semibold">About</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-2">{f.description}</p></section>
          ) : null}

          {f.services.length ? (
            <section aria-labelledby="services"><h2 id="services" className="text-base font-semibold">Services</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {f.services.map((s) => <li key={s} className="rounded-full border border-line px-3 py-1 text-xs text-ink-2">{s}</li>)}
              </ul></section>
          ) : null}

          {f.kind === "hospital" && f.departments?.length ? (
            <section aria-labelledby="departments"><h2 id="departments" className="text-base font-semibold">Departments</h2>
              <ul className="mt-2 grid gap-1 text-sm text-ink-2 sm:grid-cols-2">
                {f.departments.map((d) => <li key={d}>{d}</li>)}
              </ul></section>
          ) : null}

          <section aria-labelledby="doctors">
            <h2 id="doctors" className="text-base font-semibold">Doctors and dentists you can book here</h2>
            {f.practitioners.length ? (
              <ul className="mt-3 grid gap-3">
                {f.practitioners.map((card) => <ListingCard key={card.kind + card.slug} card={card} />)}
              </ul>
            ) : <p className="mt-2 text-sm text-ink-2">No doctors at this {f.kind} take online bookings on Wumi yet.</p>}
          </section>
        </article>

        <aside aria-labelledby="visit" className="h-fit space-y-5 rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] lg:sticky lg:top-24">
          <h2 id="visit" className="flex items-center gap-2 text-base font-semibold"><Clock className="h-4 w-4" aria-hidden="true" />Opening hours</h2>
          {days.length ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {days.map((d) => (
                <div key={d} className="contents">
                  <dt className="text-ink-3">{DAY_LABEL[d]}</dt>
                  <dd className="text-ink">{f.hours[d]!.map((s) => `${s.open}–${s.close}`).join(", ")}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="text-sm text-ink-2">Opening hours are not listed yet.</p>}
          {f.appointment_phone ? (
            <a href={`tel:${f.appointment_phone}`} className="flex min-h-11 items-center gap-2 text-sm font-medium text-ink hover:text-tide">
              <Phone className="h-4 w-4" aria-hidden="true" />Call for appointments: {f.appointment_phone}
            </a>
          ) : null}
          {mapHref ? (
            <a href={mapHref} rel="noopener noreferrer" target="_blank" className="flex min-h-11 items-center gap-2 text-sm text-ink-2 underline hover:text-tide">
              <MapPin className="h-4 w-4" aria-hidden="true" />Open the map (opens in a new tab)
            </a>
          ) : null}
        </aside>
      </div>
    </PublicShell>
  );
}
