import { formatDay } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { certificateToday } from "@/lib/certificate-validity";
import { refusal } from "@/lib/errors";
import { readFacilities } from "@/lib/facility-context";
import { listingPath } from "@/lib/public-directory.mjs";
import { createServerSupabase } from "@/lib/supabase/server";
import { decideListing } from "./actions";

export const instant = false;

type Decision = { decision: string; reason: string | null; at: string } | null;
type Item = {
  kind: "practitioner" | "facility";
  id: string;
  name: string;
  submitted_at: string | null;
  verification_summary: {
    slug: string | null;
    verified?: boolean;
    verification?: { pmdc_registration_no: string; verified_on: string } | null;
    specialties?: string[];
    facility_type?: string;
    facility_status?: string;
    organization_status?: string | null;
    city?: string | null;
    eligible?: boolean;
    licence_on_record?: boolean;
    last_decision: Decision;
  };
};

const TABS = [
  { status: "pending_review", label: "Waiting for review" },
  { status: "published", label: "Published" },
  { status: "unpublished", label: "Unpublished" },
  { status: "draft", label: "Drafts" },
  { status: "suspended", label: "Suspended" },
] as const;
const DECIDE: Record<string, ("publish" | "unpublish" | "reject")[]> = {
  pending_review: ["publish", "reject", "unpublish"],
  published: ["unpublish"],
  unpublished: ["publish"],
};
const VERB = { publish: "Publish", unpublish: "Unpublish", reject: "Send back to draft" };
const OK: Record<string, string> = { publish: "The listing is published.", unpublish: "The listing is unpublished.", reject: "The listing was sent back to draft." };
const FIELD = "w-full min-h-11 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 text-sm text-ink focus:border-tide focus:outline-none";
const BUTTON = "inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm font-medium text-ink hover:border-tide";
const day = (v: string | null | undefined) => formatDay(v);

export default async function DirectoryModerationPage({ searchParams }: PageProps<"/platform/directory-moderation">) {
  const sp = await searchParams;
  const status = TABS.some((t) => t.status === sp.status) ? (sp.status as string) : "pending_review";
  const supabase = await createServerSupabase();
  const facilities = await readFacilities(supabase);

  const header = (
    <PageHeader kicker="Super Admin Governance" title="Directory moderation"
      subtitle="Check each listing before the public can see it. Doctors need a current PMDC check; clinics and hospitals need a checked licence." />
  );
  if (!facilities.some((f) => f.role === "super_admin")) {
    return (
      <div className="space-y-6">{header}
        <SectionCard><EmptyState icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />} title="Only platform super administrators can moderate listings"
          description="Switch to a super administrator account." actionHref="/" actionLabel="Return to workspace" /></SectionCard>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("api_list_directory_moderation", {
    p_status: status, p_kind: null, p_cursor: typeof sp.cursor === "string" ? sp.cursor : null, p_limit: 25,
  });
  const items: Item[] = (data as { items?: Item[] } | null)?.items ?? [];
  const nextCursor = (data as { next_cursor?: string | null } | null)?.next_cursor ?? null;
  // The database checks the licence date against Pakistan time; UTC would refuse "today" from 00:00 to 05:00.
  const today = certificateToday();

  return (
    <div className="space-y-6">
      {header}
      {typeof sp.ok === "string" && OK[sp.ok] ? <Banner>{OK[sp.ok]}</Banner> : null}
      {typeof sp.err === "string" ? <Banner tone="warn">{refusal(sp.err)}</Banner> : null}
      {error ? <Banner tone="warn">{refusal(error.message)}</Banner> : null}

      <nav aria-label="Listing status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.status} href={`/platform/directory-moderation?status=${t.status}`} aria-current={t.status === status ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${t.status === status ? "border-tide text-tide" : "border-line text-ink-2 hover:border-tide"}`}>
            {t.label}
          </Link>
        ))}
      </nav>

      {!error && items.length === 0 ? (
        <SectionCard><EmptyState icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />} title="Nothing here" description="No listings have this status." /></SectionCard>
      ) : (
        <ul className="space-y-4">
          {items.map((item) => {
            const s = item.verification_summary;
            // Labs are listed on /labs from their test menu (derived slug), not from this profile.
            const isLab = item.kind === "facility" && s.facility_type === "lab";
            const href = s.slug && !isLab ? listingPath(item.kind === "facility" ? (s.facility_type === "hospital" ? "hospital" : "clinic") : "doctor", s.slug) : null;
            return (
              <li key={item.kind + item.id}>
                <SectionCard title={item.name} titleId={`listing-${item.id}`}
                  description={`${item.kind === "facility" ? (s.facility_type ?? "Facility") : "Doctor or dentist"} · sent ${day(item.submitted_at)}${s.city ? ` · ${s.city}` : ""}`}>
                  <dl className="grid gap-3 text-sm sm:grid-cols-3">
                    {item.kind === "practitioner" ? (
                      <>
                        <div><dt className="text-xs text-ink-3">PMDC check</dt>
                          <dd className={s.verified ? "text-success" : "text-danger"}>{s.verified && s.verification ? `PMDC ${s.verification.pmdc_registration_no}, checked ${s.verification.verified_on}` : "Not currently verified"}</dd></div>
                        <div><dt className="text-xs text-ink-3">Specialties</dt><dd className="text-ink">{s.specialties?.join(", ") || "—"}</dd></div>
                      </>
                    ) : (
                      <>
                        <div><dt className="text-xs text-ink-3">Facility and organization</dt>
                          <dd className={s.eligible ? "text-ink" : "text-danger"}>{s.facility_status ?? "—"}, organization {s.organization_status ?? "none"}{s.eligible ? "" : " (cannot be listed)"}</dd></div>
                        <div><dt className="text-xs text-ink-3">Licence evidence</dt><dd className="text-ink">{s.licence_on_record ? "Recorded at an earlier publish" : "None recorded yet"}</dd></div>
                      </>
                    )}
                    <div><dt className="text-xs text-ink-3">Last decision</dt>
                      <dd className="text-ink">{s.last_decision ? `${s.last_decision.decision} on ${day(s.last_decision.at)}${s.last_decision.reason ? `: ${s.last_decision.reason}` : ""}` : "—"}</dd></div>
                  </dl>
                  {href && status === "published" ? <Link href={href} className="mt-3 inline-flex min-h-11 items-center text-sm text-ink-2 underline hover:text-tide">Open the public page</Link> : null}
                  {isLab && status === "published" ? <p className="mt-3 text-sm text-ink-2">Patients find this lab under <Link href="/find-care/labs" className="underline hover:text-tide">Find a lab</Link> once it lists tests on its menu.</p> : null}

                  <div className="mt-4 space-y-2">
                    {(DECIDE[status] ?? []).map((decision) => (
                      <details key={decision} className="rounded-[var(--radius-sm)] border border-line p-3">
                        <summary className="cursor-pointer text-sm font-medium text-ink">{VERB[decision]}</summary>
                        <form action={decideListing} className="mt-3 grid gap-3 sm:grid-cols-2">
                          <input type="hidden" name="tab" value={status} />
                          <input type="hidden" name="kind" value={item.kind} />
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="decision" value={decision} />
                          <input type="hidden" name="requestId" value={randomUUID()} />
                          {item.kind === "facility" && decision === "publish" ? (
                            <>
                              <label className="text-xs text-ink-2">Licensing authority (for example: Punjab Healthcare Commission)
                                <input name="licenceAuthority" required maxLength={120} className={FIELD} /></label>
                              <label className="text-xs text-ink-2">Licence number
                                <input name="licenceNumber" required maxLength={60} className={FIELD} /></label>
                              <label className="text-xs text-ink-2">Date you checked it
                                <input name="checkedOn" type="date" required max={today} className={FIELD} /></label>
                              <label className="text-xs text-ink-2">Register page (optional, https)
                                <input name="registerUrl" type="url" pattern="https://.*" maxLength={300} className={FIELD} /></label>
                              <label className="flex min-h-11 items-center gap-2 text-sm text-ink sm:col-span-2">
                                <input name="attestation" type="checkbox" required className="h-5 w-5" />
                                I checked this licence myself on the authority&apos;s register and it is current.
                              </label>
                            </>
                          ) : null}
                          <label className="text-xs text-ink-2 sm:col-span-2">Reason{decision === "publish" ? " (optional)" : ", shown to the listing owner"}
                            <textarea name="reason" required={decision !== "publish"} minLength={decision === "publish" ? undefined : 3} maxLength={500} rows={2} className={FIELD} /></label>
                          <div className="sm:col-span-2"><SubmitButton className={BUTTON}>{VERB[decision]}</SubmitButton></div>
                        </form>
                      </details>
                    ))}
                  </div>
                </SectionCard>
              </li>
            );
          })}
        </ul>
      )}
      {nextCursor ? <Link href={`/platform/directory-moderation?status=${status}&cursor=${nextCursor}`} className={BUTTON}>More listings</Link> : null}
    </div>
  );
}
