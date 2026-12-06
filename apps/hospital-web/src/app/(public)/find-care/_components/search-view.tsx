import Link from "next/link";
import { Search } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { refusal } from "@/lib/errors";
import type { Card } from "@/lib/public-directory.mjs";
import { searchArgs } from "@/lib/public-directory.mjs";
import { callPublicDirectory } from "@/lib/public-directory-server";
import { DirectoryComingSoon, PublicShell } from "./public-shell";
import { ListingCard } from "./listing-card";

type Sp = Record<string, string | string[] | undefined>;
type SpecialtyRow = { code: string; display: string; is_bookable: boolean };

const FIELD = "w-full min-h-11 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 text-sm text-ink focus:border-tide focus:outline-none";
const LABEL = "mb-1.5 block text-xs font-medium text-ink-2";

export async function loadSpecialties(): Promise<SpecialtyRow[]> {
  const res = await callPublicDirectory<SpecialtyRow[]>("api_list_specialties", { p_bookable_only: true }, false);
  return Array.isArray(res.data) ? res.data : [];
}

/** Server-rendered search: a plain GET form, so it works without JavaScript and every result page has a URL. */
export async function SearchView({ sp, specialtyCode, heading }: { sp: Sp; specialtyCode?: string | null; heading: string }) {
  const args = searchArgs(sp, specialtyCode ?? null);
  const [result, specialties] = await Promise.all([
    callPublicDirectory<{ items: Card[]; next_cursor: string | null }>("api_public_search_care", args),
    loadSpecialties(),
  ]);
  if (result.code === "feature_disabled") {
    return <PublicShell><DirectoryComingSoon /></PublicShell>;
  }
  const items = result.data?.items ?? [];
  const value = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const nextHref = result.data?.next_cursor
    ? "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => typeof v === "string")) as Record<string, string>, cursor: result.data.next_cursor }).toString()
    : null;
  const action = specialtyCode ? `/find-care/${specialtyCode}` : "/find-care";

  return (
    <PublicShell>
      <p className="font-mono text-xs font-medium uppercase tracking-[.1em] text-tide">Find care</p>
      <h1 className="mt-2">{heading}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">
        Search PMDC-checked doctors and dentists, and licensed clinics and hospitals. Wumi helps you find and book care. It does not
        rate or recommend doctors.
      </p>

      <form method="get" action={action} role="search" aria-label="Search for care" className="mt-6 rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)] sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="q" className={LABEL}>Name, specialty or clinic</label>
            <input id="q" name="q" type="search" defaultValue={value("q")} minLength={2} maxLength={80} placeholder="For example: skin, braces, Dr. Amna" className={FIELD} />
          </div>
          <div>
            <label htmlFor="city" className={LABEL}>City or area</label>
            <input id="city" name="city" defaultValue={value("city")} maxLength={60} placeholder="For example: Lahore" autoComplete="address-level2" className={FIELD} />
          </div>
          {specialtyCode ? null : (
            <div>
              <label htmlFor="specialty" className={LABEL}>Specialty</label>
              <select id="specialty" name="specialty" defaultValue={value("specialty")} className={FIELD}>
                <option value="">Any specialty</option>
                {specialties.map((s) => <option key={s.code} value={s.code}>{s.display}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="kind" className={LABEL}>Looking for</label>
            <select id="kind" name="kind" defaultValue={value("kind")} className={FIELD}>
              <option value="">Doctors, dentists and clinics</option>
              <option value="doctor">Doctors</option>
              <option value="dentist">Dentists</option>
              <option value="clinic">Clinics</option>
              <option value="hospital">Hospitals</option>
            </select>
          </div>
          <div>
            <label htmlFor="within" className={LABEL}>Open time</label>
            <select id="within" name="within" defaultValue={value("within")} className={FIELD}>
              <option value="">Any time</option>
              <option value="0">Today</option>
              <option value="2">In the next 3 days</option>
              <option value="6">This week</option>
            </select>
          </div>
          <div>
            <label htmlFor="mode" className={LABEL}>Visit type</label>
            <select id="mode" name="mode" defaultValue={value("mode")} className={FIELD}>
              <option value="">In person or video</option>
              <option value="in_person">In person</option>
              <option value="video">Video</option>
            </select>
          </div>
          <div>
            <label htmlFor="gender" className={LABEL}>Doctor</label>
            <select id="gender" name="gender" defaultValue={value("gender")} className={FIELD}>
              <option value="">Any</option>
              <option value="female">Woman</option>
              <option value="male">Man</option>
            </select>
          </div>
          <div>
            <label htmlFor="language" className={LABEL}>Language</label>
            <input id="language" name="language" defaultValue={value("language")} maxLength={40} placeholder="For example: Urdu" className={FIELD} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            <Search className="h-4 w-4" aria-hidden="true" /> Search
          </button>
          <Link href="/find-care" className="inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-tide">Clear</Link>
        </div>
      </form>

      <section aria-labelledby="results-heading" className="mt-8">
        <h2 id="results-heading" className="sr-only">Results</h2>
        {result.code ? (
          <Banner tone="warn">
            {result.code === "rate_limited"
              ? "Too many searches from this connection. Wait a minute, then search again."
              : result.code === "invalid_argument"
                ? "Some search words could not be used. Use at least 2 letters and try again."
                : refusal(result.code)}
          </Banner>
        ) : items.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-line bg-raised">
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              title="No matching listings yet"
              description="Try a nearby city, fewer filters, or a different spelling. New doctors and clinics are added as Wumi checks them."
              actionHref="/find-care"
              actionLabel="See all listings"
            />
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-ink-3" aria-live="polite">
              Showing {items.length} {items.length === 1 ? "listing" : "listings"}, soonest open time first.
            </p>
            <ul className="grid gap-3 lg:grid-cols-2">
              {items.map((card) => <ListingCard key={card.kind + card.slug} card={card} />)}
            </ul>
            {nextHref ? (
              <div className="mt-6 text-center">
                <Link href={nextHref} className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm font-medium text-ink hover:border-tide">
                  More results
                </Link>
              </div>
            ) : null}
          </>
        )}
      </section>
    </PublicShell>
  );
}
