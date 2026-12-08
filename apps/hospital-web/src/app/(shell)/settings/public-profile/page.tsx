import { ClaimSafeTextarea } from "@/components/ui/claim-safe-textarea";
import { formatDay } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Globe } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import type { HoursSpan } from "@/lib/public-directory.mjs";
import { DAY_KEYS, DAY_LABEL, listingPath } from "@/lib/public-directory.mjs";
import { createServerSupabase } from "@/lib/supabase/server";
import { saveFacilityProfile, submitFacilityProfile } from "./actions";

export const instant = false;

type Mine = {
  facility: { id: string; name: string; type: string; address: Record<string, string | undefined>; eligible: boolean };
  profile: {
    slug: string; description: string | null; services: string[]; hours: Partial<Record<string, HoursSpan[]>>;
    map_pin: { lat: number; lng: number } | null; appointment_phone: string | null; departments: string[];
    publish_status: string; published_at: string | null; submitted_at: string | null; version: number;
  } | null;
  last_decision: { decision: string; reason: string | null; at: string } | null;
};

const STATUS: Record<string, string> = {
  draft: "Draft: not visible to the public.",
  pending_review: "Waiting for Wumi to review. Not visible to the public until it is published.",
  published: "Published: anyone can see this listing.",
  unpublished: "Unpublished: hidden from the public.",
  suspended: "Suspended by Wumi: hidden from the public.",
};
const MISSING: Record<string, string> = {
  description: "a description of at least 20 characters", city: "the city", hours: "opening hours",
  slug: "a valid web address", photos: "photos", services: "services", address: "the address",
  map_pin: "a map pin inside Pakistan", appointment_phone: "a Pakistani phone number", departments: "departments",
};
const PROVINCES = ["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Jammu and Kashmir"];
const FIELD = "w-full min-h-11 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 text-sm text-ink focus:border-tide focus:outline-none";
const LABEL = "mb-1.5 block text-xs font-medium text-ink-2";
const BUTTON = "inline-flex min-h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-fg hover:bg-accent-hover";

export default async function PublicProfileSettingsPage({ searchParams }: PageProps<"/settings/public-profile">) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const header = <PageHeader kicker="Settings" title="Public profile" subtitle="What patients see about this facility on Wumi's care directory. Wumi reviews every change before it goes live." />;
  if (!facility) {
    return <div className="space-y-6">{header}<SectionCard><EmptyState icon={<Globe className="h-5 w-5" aria-hidden="true" />} title="Choose a facility first" description="Pick the facility you manage from the facility switcher." /></SectionCard></div>;
  }

  const { data, error } = await supabase.rpc("api_get_my_facility_public_profile", { p_facility_id: facility.organization_id });
  if (error || !data) {
    return <div className="space-y-6">{header}<Banner tone="warn">{refusal(error?.message ?? "request_failed")} Only a facility administrator can edit the public profile.</Banner></div>;
  }
  const { facility: f, profile: p, last_decision: last } = data as Mine;
  const kind = f.type === "hospital" ? "hospital" : "clinic";
  const missing = typeof sp.missing === "string" ? sp.missing.split(",").map((k) => MISSING[k]).filter(Boolean) : [];
  const span = (d: string, n: number) => p?.hours[d]?.[n - 1];

  return (
    <div className="space-y-6">
      {header}
      {sp.ok === "saved" ? <Banner>Saved.{p?.publish_status === "pending_review" ? " Wumi will review the change before it shows publicly." : ""}</Banner> : null}
      {sp.ok === "submitted" ? <Banner>Sent to Wumi for review.</Banner> : null}
      {typeof sp.err === "string" ? <Banner tone="warn">{refusal(sp.err)}{missing.length ? ` Check: ${missing.join(", ")}.` : ""}</Banner> : null}
      {!f.eligible ? <Banner tone="warn">This facility cannot be listed until it is active and its organization is approved by Wumi.</Banner> : null}

      <SectionCard title="Status" titleId="status">
        <p className="text-sm text-ink">{p ? STATUS[p.publish_status] ?? p.publish_status : "Not started. Fill in the form below and save."}</p>
        {last?.reason ? <p className="mt-2 text-sm text-ink-2">Note from Wumi ({formatDay(last.at)}): {last.reason}</p> : null}
        {p?.publish_status === "published" ? <Link href={listingPath(kind, p.slug) ?? "/find-care"} className="mt-2 inline-flex min-h-11 items-center text-sm underline hover:text-tide">Open the public page</Link> : null}
        {p && (p.publish_status === "draft" || p.publish_status === "unpublished") ? (
          <form action={submitFacilityProfile} className="mt-3">
            <input type="hidden" name="requestId" value={randomUUID()} />
            <SubmitButton className={BUTTON}>Send for review</SubmitButton>
          </form>
        ) : null}
      </SectionCard>

      <form action={saveFacilityProfile} className="space-y-6">
        <input type="hidden" name="requestId" value={randomUUID()} />
        <input type="hidden" name="baseVersion" value={p?.version ?? 0} />
        <SectionCard title="About" titleId="about">
          <div className="grid gap-4">
            {!p?.published_at ? (
              <div><label htmlFor="slug" className={LABEL}>Web address (letters, numbers and dashes; it cannot change after the first publish)</label>
                <div className="flex items-center gap-1 text-sm text-ink-3">/{kind}s/<input id="slug" name="slug" defaultValue={p?.slug ?? ""} pattern="[a-z0-9]+(-[a-z0-9]+)*" minLength={3} maxLength={80} placeholder="Leave empty to use the name and city" className={FIELD} /></div></div>
            ) : <p className="text-sm text-ink-2">Web address: /{kind}s/{p.slug}</p>}
            <div><label htmlFor="description" className={LABEL}>Description (no claims like &quot;best&quot; or &quot;guaranteed&quot;; PMDC rules do not allow them)</label>
              <ClaimSafeTextarea id="description" name="description" rows={5} maxLength={1200} defaultValue={p?.description ?? ""} className={FIELD} /></div>
            <div><label htmlFor="services" className={LABEL}>Services, one per line</label>
              <ClaimSafeTextarea id="services" name="services" rows={4} defaultValue={p?.services.join("\n") ?? ""} className={FIELD} /></div>
            {kind === "hospital" ? (
              <div><label htmlFor="departments" className={LABEL}>Departments, one per line</label>
                <ClaimSafeTextarea id="departments" name="departments" rows={4} defaultValue={p?.departments.join("\n") ?? ""} className={FIELD} /></div>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard title="Address and contact" titleId="address">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label htmlFor="line1" className={LABEL}>Street address</label><input id="line1" name="line1" maxLength={120} defaultValue={f.address.line1 ?? ""} className={FIELD} /></div>
            <div><label htmlFor="area" className={LABEL}>Area</label><input id="area" name="area" maxLength={120} defaultValue={f.address.area ?? ""} className={FIELD} /></div>
            <div><label htmlFor="city" className={LABEL}>City</label><input id="city" name="city" required minLength={2} maxLength={120} defaultValue={f.address.city ?? ""} className={FIELD} /></div>
            <div><label htmlFor="province" className={LABEL}>Province</label>
              <select id="province" name="province" defaultValue={f.address.province ?? ""} className={FIELD}>
                <option value="">Choose</option>{PROVINCES.map((pr) => <option key={pr}>{pr}</option>)}
              </select></div>
            <div><label htmlFor="appointmentPhone" className={LABEL}>Appointment phone line (optional, shown publicly; not a personal number)</label>
              <input id="appointmentPhone" name="appointmentPhone" type="tel" maxLength={20} defaultValue={p?.appointment_phone ?? ""} placeholder="042 1234 5678" className={FIELD} /></div>
            <div><label htmlFor="lat" className={LABEL}>Map pin latitude (optional)</label><input id="lat" name="lat" type="number" step="any" min={23} max={38} defaultValue={p?.map_pin?.lat ?? ""} className={FIELD} /></div>
            <div><label htmlFor="lng" className={LABEL}>Map pin longitude (optional)</label><input id="lng" name="lng" type="number" step="any" min={60} max={78} defaultValue={p?.map_pin?.lng ?? ""} className={FIELD} /></div>
          </div>
        </SectionCard>

        <SectionCard title="Opening hours" titleId="hours" description="Leave a day empty if you are closed. Add a second time range for a break, for example 09:00 to 13:00 and 17:00 to 21:00.">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-3"><th scope="col" className="py-1 pr-3">Day</th><th scope="col">Opens</th><th scope="col">Closes</th><th scope="col">Opens again</th><th scope="col">Closes</th></tr></thead>
            <tbody>
              {DAY_KEYS.map((d) => (
                <tr key={d}>
                  <th scope="row" className="py-1 pr-3 text-left font-medium text-ink">{DAY_LABEL[d]}</th>
                  {[1, 2].flatMap((n) => (["open", "close"] as const).map((k) => (
                    <td key={`${n}${k}`} className="py-1 pr-2">
                      <input type="time" name={`${d}_${k}_${n}`} aria-label={`${DAY_LABEL[d]} ${k === "open" ? "opens" : "closes"}${n === 2 ? " (second range)" : ""}`} defaultValue={span(d, n)?.[k] ?? ""} className={FIELD} />
                    </td>
                  )))}
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>

        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className={BUTTON}>Save</SubmitButton>
          {p?.publish_status === "published" ? <p className="text-xs text-ink-3">Saving a published profile sends it back to Wumi for review.</p> : null}
        </div>
      </form>
    </div>
  );
}
