import { MessageSquareHeart } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { submitPatientFeedback } from "./actions";

export const instant = false;

const CONTROL =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";

export default async function PatientFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [sp, supabase] = await Promise.all([searchParams, createServerSupabase()]);
  const [{ data: providerRows }, { data: directFacilities }] = await Promise.all([
    supabase.rpc("api_search_providers", {
      p_query: "",
      p_mode: "provider",
      p_organization_id: null,
      p_specialty_code: null,
    }),
    supabase.from("facilities").select("id, name").order("name").limit(20),
  ]);

  const facilityMap = new Map<string, { id: string; name: string }>();
  for (const f of directFacilities ?? []) {
    if (f?.id && f?.name) facilityMap.set(f.id, { id: f.id, name: f.name });
  }
  if (Array.isArray(providerRows)) {
    for (const p of providerRows as { organizations?: { id?: string; name?: string }[] }[]) {
      for (const org of p.organizations ?? []) {
        if (org?.id && org?.name && !facilityMap.has(org.id)) {
          facilityMap.set(org.id, { id: org.id, name: org.name });
        }
      }
    }
  }
  const facilities = [...facilityMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feedback and assisted support"
        subtitle="Share how your visit went or request assisted follow-up. Ratings are shown to the clinic only once at least 5 different patients have responded, so individual patients cannot be identified."
      />

      {sp.err && (
        <Banner tone="warn">
          {sp.err === "invalid_argument"
            ? "Select a facility, choose a rating from 1 to 5, and enter at least 5 characters."
            : refusal(sp.err)}
        </Banner>
      )}
      {sp.ok === "submitted" && (
        <Banner tone="success">
          Your encrypted feedback has been recorded for the facility quality team.
        </Banner>
      )}

      <SectionCard
        title="Share your experience"
        description="Your written note is encrypted at rest and never shown in public summaries."
      >
        <form action={submitPatientFeedback} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="grid gap-1.5 text-sm font-medium text-ink-2 sm:col-span-2">
              Facility
              <select name="facilityId" required defaultValue="" className={CONTROL}>
                <option value="" disabled>
                  Choose a clinic or hospital
                </option>
                {(facilities ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium text-ink-2">
              Experience rating (1–5)
              <select name="rating" required defaultValue="5" className={CONTROL}>
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Fair</option>
                <option value="2">2 — Needs improvement</option>
                <option value="1">1 — Poor</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-ink-2">
              Preferred language for support
              <select name="preferredLanguage" defaultValue="en" className={CONTROL}>
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="ar">Arabic</option>
              </select>
            </label>

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-ink-2">
                <input
                  type="checkbox"
                  name="assistedSupport"
                  className="h-4 w-4 accent-[var(--accent-text)]"
                />
                Request assisted support follow-up
              </label>
            </div>
          </div>

          <label className="grid gap-1.5 text-sm font-medium text-ink-2">
            Feedback details
            <textarea
              name="feedbackText"
              rows={4}
              minLength={5}
              maxLength={2000}
              required
              placeholder="Tell us what worked well or where you needed help..."
              className={CONTROL}
            />
          </label>

          <div className="flex justify-end">
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              Submit feedback
            </SubmitButton>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
