import Link from "next/link";
import { BadgeCheck, Building2, CalendarClock, MapPin, Stethoscope } from "lucide-react";
import type { Card } from "@/lib/public-directory.mjs";
import { formatFee, listingPath, MODE_LABEL, NEXT_AVAILABLE_LABEL } from "@/lib/public-directory.mjs";

export function photoSrc(url: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  return url && base && url.startsWith("/storage/v1/object/public/directory-public/") ? base + url : null;
}

export function Initials({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-sunken font-semibold text-ink-2 ${size === "lg" ? "h-24 w-24 text-2xl" : "h-14 w-14 text-base"}`}>
      {letters || "W"}
    </span>
  );
}

export function PmdcBadge({ verification }: { verification: Card["verification"] }) {
  if (!verification?.pmdc_verified) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-tide/40 px-2 py-0.5 text-xs font-medium text-tide">
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
      PMDC {verification.pmdc_registration_no}, checked {verification.verified_on}
    </span>
  );
}

/** One result. Only public, allow-listed fields from api_public_search_care. */
export function ListingCard({ card }: { card: Card }) {
  const href = listingPath(card.kind, card.slug);
  if (!href) return null;
  const isPerson = card.kind === "doctor" || card.kind === "dentist";
  const name = [card.title, card.display_name].filter(Boolean).join(" ");
  const fee = formatFee(card.fee);
  const photo = photoSrc(card.photo_url);
  const place = [card.area, card.city].filter(Boolean).join(", ");
  return (
    <li className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)] transition-colors hover:border-line-strong sm:p-5">
      <div className="flex gap-4">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- public bucket image, sized by CSS
          <img src={photo} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-full object-cover" />
        ) : isPerson ? (
          <Initials name={card.display_name} />
        ) : (
          <span aria-hidden="true" className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line bg-sunken text-ink-3">
            <Building2 className="h-6 w-6" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug text-ink">
            <Link href={href} className="rounded-[var(--radius-sm)] hover:text-tide">
              {name}
            </Link>
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">
            {card.specialties.length > 0 ? card.specialties.map((s) => s.display).join(", ") : isPerson ? "" : card.kind === "hospital" ? "Hospital" : "Clinic"}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-3">
            {card.practice_name || place ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {[card.practice_name, place].filter(Boolean).join(" · ")}
                {card.practice_label === "solo_practice" ? " · Solo practice" : ""}
              </span>
            ) : null}
            {card.next_available ? (
              <span className="inline-flex items-center gap-1 text-success">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                {NEXT_AVAILABLE_LABEL[card.next_available]}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                No open times in the next two weeks
              </span>
            )}
            {isPerson && card.consultation_modes.length > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                {card.consultation_modes.map((m) => MODE_LABEL[m] ?? m).join(", ")}
              </span>
            ) : null}
            {fee ? <span>Fee {fee}</span> : null}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <PmdcBadge verification={card.verification} />
            <Link href={href} className="ml-auto inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
              {isPerson ? "View and book" : "View clinic"}
              <span className="sr-only">: {name}</span>
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}
