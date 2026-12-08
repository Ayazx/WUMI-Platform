// Wave 13 · Track 4 · pure helpers for the public care directory (no server or browser APIs, so
// scripts/public-directory.test.mjs and the edge middleware can import them directly).

/** Public prefixes (contract §5). A prefix ending in "/" needs something after it. */
export const PUBLIC_PREFIXES = ["/find-care", "/doctors/", "/dentists/", "/clinics/", "/hospitals/", "/labs/", "/join"];

export function isPublicDirectoryPath(path) {
  if (typeof path !== "string") return false;
  return PUBLIC_PREFIXES.some((p) => (p.endsWith("/") ? path.startsWith(p) && path.length > p.length : path === p || path.startsWith(p + "/")));
}

export const KINDS = ["doctor", "dentist", "clinic", "hospital"];
const KIND_PATH = { doctor: "/doctors/", dentist: "/dentists/", clinic: "/clinics/", hospital: "/hospitals/" };
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function listingPath(kind, slug) {
  return Object.hasOwn(KIND_PATH, kind) && typeof slug === "string" && SLUG.test(slug) ? KIND_PATH[kind] + slug : null;
}

/** First hop of x-forwarded-for, else x-real-ip; never trusted for anything but rate keys. */
export function clientIpFrom(forwardedFor, realIp) {
  const first = typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "";
  return (first || (typeof realIp === "string" ? realIp.trim() : "") || "unknown").slice(0, 64);
}

const MODES = ["in_person", "video"];
const GENDERS = ["female", "male"];

/** URL search params -> api_public_search_care arguments. Invalid values are dropped, not sent. */
export function searchArgs(sp, specialtyFromPath = null) {
  const one = (k) => (typeof sp?.[k] === "string" ? sp[k].trim() : "");
  const q = one("q").slice(0, 80);
  const within = Number.parseInt(one("within"), 10);
  const specialty = specialtyFromPath ?? one("specialty");
  return {
    p_query: q.length >= 2 ? q : null,
    p_specialty_code: SLUG.test(specialty) ? specialty : null,
    p_city: one("city").slice(0, 60) || null,
    p_kind: KINDS.includes(one("kind")) ? one("kind") : null,
    p_mode: MODES.includes(one("mode")) ? one("mode") : null,
    p_gender: GENDERS.includes(one("gender")) ? one("gender") : null,
    p_language: one("language").slice(0, 40) || null,
    p_available_within_days: Number.isInteger(within) && within >= 0 && within <= 13 ? within : null,
    p_cursor: /^\d{1,4}$/.test(one("cursor")) ? one("cursor") : null,
    p_limit: 20,
  };
}

export function formatFee(fee) {
  if (!fee || !Number.isInteger(fee.amount_minor) || fee.currency !== "PKR") return null;
  return "Rs " + new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(fee.amount_minor / 100);
}

export const NEXT_AVAILABLE_LABEL = { today: "Available today", tomorrow: "Available tomorrow", this_week: "Available this week", later: "Available in the next two weeks" };

export const MODE_LABEL = { in_person: "In person", video: "Video", audio: "Phone call" };

const DAY_SCHEMA = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function postalAddress(area, city, province) {
  const a = { "@type": "PostalAddress", addressCountry: "PK" };
  if (city) a.addressLocality = city;
  if (province) a.addressRegion = province;
  if (area) a.streetAddress = area;
  return a;
}

/**
 * schema.org JSON-LD from PUBLIC profile fields only. No aggregateRating or review: Wumi has no
 * review policy yet (D-7, RESEARCH Q6).
 */
export function practitionerJsonLd(p, baseUrl) {
  const url = baseUrl + listingPath(p.kind, p.slug);
  const ld = {
    "@context": "https://schema.org",
    "@type": p.kind === "dentist" ? "Dentist" : "Physician",
    name: [p.title, p.display_name].filter(Boolean).join(" "),
    url,
    medicalSpecialty: (p.specialties ?? []).map((s) => s.display),
    address: postalAddress(p.area, p.city, null),
  };
  if (p.photo_url) ld.image = new URL(p.photo_url, baseUrl).toString();
  if (p.languages?.length) ld.knowsLanguage = p.languages;
  const fee = formatFee(p.fee);
  if (fee) ld.priceRange = fee;
  if (p.verification?.pmdc_registration_no) {
    ld.identifier = { "@type": "PropertyValue", propertyID: "PMDC registration", value: p.verification.pmdc_registration_no };
  }
  if (p.practice_name) ld.parentOrganization = { "@type": "MedicalClinic", name: p.practice_name };
  return ld;
}

export function facilityJsonLd(f, baseUrl) {
  const ld = {
    "@context": "https://schema.org",
    "@type": f.kind === "hospital" ? "Hospital" : "MedicalClinic",
    name: f.name,
    url: baseUrl + listingPath(f.kind, f.slug),
    address: postalAddress(f.address?.area, f.address?.city, f.address?.province),
  };
  if (f.description) ld.description = f.description;
  if (f.photos?.length) ld.image = f.photos.map((u) => new URL(u, baseUrl).toString());
  if (f.appointment_phone) ld.telephone = f.appointment_phone;
  if (f.map_pin) ld.geo = { "@type": "GeoCoordinates", latitude: f.map_pin.lat, longitude: f.map_pin.lng };
  const hours = Object.entries(f.hours ?? {}).flatMap(([day, spans]) =>
    Object.hasOwn(DAY_SCHEMA, day) && Array.isArray(spans)
      ? spans.map((s) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/" + DAY_SCHEMA[day], opens: s.open, closes: s.close }))
      : []);
  if (hours.length) ld.openingHoursSpecification = hours;
  if (f.kind === "hospital" && f.departments?.length) ld.availableService = f.departments.map((name) => ({ "@type": "MedicalSpecialty", name }));
  return ld;
}

/** Safe to place inside <script type="application/ld+json">: no "</script>" break-out. */
export function jsonLdText(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

export const DAY_KEYS = Object.keys(DAY_SCHEMA);
export const DAY_LABEL = DAY_SCHEMA;

/** Browser mirror of authz.directory_has_prohibited_claim, so a refused claim never costs the admin the rest of the form. */
export const PROHIBITED_CLAIM =
  /(\bbest\b|\bno\.? ?1\b|\bnumber one\b|#1|\btop[- ]rated\b|\btop[- ]ranked\b|\bleading\b|\bguarantee[sd]?\b|\bguaranteed\b|100 ?%|\bsuccess rates?\b|\bcure rates?\b|\bcheapest\b|\bfinest\b|\bworld[- ]class\b|\baward[- ]winning\b|\bmost trusted\b|\bunmatched\b|\bunrivall?ed\b|\bpermanent cure\b|\bmiracle\b)/i;
