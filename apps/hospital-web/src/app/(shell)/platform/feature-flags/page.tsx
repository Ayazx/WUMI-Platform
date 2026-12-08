import { formatTimestamp } from "@/lib/clinic-time";
import tableStyles from "@/components/ui/desk-table.module.css";
import { ReviewForm } from "@/components/ui/review-form";
import { ShieldAlert, ToggleLeft } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { readFacilities } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { setDentalEnabled, setFeatureFlag } from "./actions";

export const instant = false;

type Flag = {
  key: string;
  enabled: boolean;
  description: string;
  updated_at: string | null;
  updated_by_name: string | null;
  last_reason: string | null;
};

const stamp = (value: string | null | undefined) => formatTimestamp(value);
const TH = "px-4 py-3 font-medium";
const TD = "px-4 py-3 text-ink-2";
const INPUT_CLASS =
  "w-full min-w-[12rem] rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink focus:outline-none";

export default async function FeatureFlagsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; key?: string; name?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facilities = await readFacilities(supabase);
  const header = (
    <PageHeader
      kicker="Super Admin Governance"
      title="Feature switches"
      subtitle="Turn wave-13 features on or off for everyone. Every change needs a reason and is kept in the audit log."
    />
  );

  if (!facilities.some((f) => f.role === "super_admin")) {
    return (
      <div className="space-y-6">
        {header}
        <SectionCard>
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="Feature switches are restricted"
            description="Only platform super administrators can change feature switches."
            actionHref="/"
            actionLabel="Return to workspace"
          />
        </SectionCard>
      </div>
    );
  }

  const [{ data, error }, { data: dentalData, error: dentalError }] = await Promise.all([
    supabase.rpc("api_list_feature_flags"),
    supabase.rpc("api_list_dental_facilities"),
  ]);
  const dentalFacilities: { id: string; name: string; type: string; enabled: boolean }[] = Array.isArray(dentalData) ? dentalData : [];
  const flags: Flag[] = Array.isArray(data?.items) ? data.items : [];

  return (
    <div className="space-y-8">
      {header}
      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {(sp.ok === "on" || sp.ok === "off") && sp.key && (
          <Banner>
            {sp.key} is now {sp.ok}. The change and its reason are in the audit log.
          </Banner>
        )}
        {(sp.ok === "dental-on" || sp.ok === "dental-off") && (
          <Banner>
            Dental is now {sp.ok === "dental-on" ? "on" : "off"} for {sp.name || "that facility"}. The change and its reason are in the audit log.
          </Banner>
        )}
        {error && <Banner tone="warn">{refusal(error.message)}</Banner>}
      </div>

      <SectionCard
        title="Switches"
        titleId="feature-flags-heading"
        description="Switches are added by database migrations only, never from this screen."
        noPadding
      >
        {error ? (
          <p role="status" className="px-5 py-4 text-sm text-ink-2">Switches could not be loaded.</p>
        ) : flags.length === 0 ? (
          <EmptyState
            icon={<ToggleLeft className="h-5 w-5" aria-hidden="true" />}
            title="No switches yet"
            description="Switches appear here once the migrations that add them have run."
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
              <caption className="sr-only">Feature switches</caption>
              <thead>
                <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                  <th scope="col" className={TH}>Switch</th>
                  <th scope="col" className={TH}>State</th>
                  <th scope="col" className={TH}>Last change</th>
                  <th scope="col" className={TH}>Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {flags.map((flag) => {
                  const next = !flag.enabled;
                  const verb = next ? "Turn on" : "Turn off";
                  return (
                    <tr key={flag.key} className="align-top">
                      <td data-label="Switch" data-wide className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-ink">{flag.key}</div>
                        <div className="mt-0.5 text-xs text-ink-3">{flag.description}</div>
                      </td>
                      <td data-label="State" className={TD}>
                        <span className={flag.enabled ? "font-semibold text-success" : "text-ink-3"}>
                          {flag.enabled ? "On" : "Off"}
                        </span>
                      </td>
                      <td data-label="Last change" className={TD}>
                        {flag.updated_by_name ? (
                          <>
                            <div>{flag.updated_by_name}</div>
                            <div className="font-mono text-xs tabular-nums text-ink-3">{stamp(flag.updated_at)}</div>
                            {flag.last_reason && <div className="mt-0.5 text-xs text-ink-3">{flag.last_reason}</div>}
                          </>
                        ) : (
                          <span className="text-ink-3">Never changed (seeded {stamp(flag.updated_at)})</span>
                        )}
                      </td>
                      <td data-label="Change" data-wide className="px-4 py-3">
                        <ReviewForm
                          action={setFeatureFlag}
                          title={`${verb} ${flag.key}`}
                          description={`${verb} ${flag.key} for every user now. ${flag.description}`}
                          confirmLabel={verb}
                          fields={[["reason", "Reason"]]}
                          className="flex flex-wrap items-end gap-2"
                        >
                          <input type="hidden" name="key" value={flag.key} />
                          <input type="hidden" name="enabled" value={String(next)} />
                          <input type="hidden" name="requestId" value={crypto.randomUUID()} />
                          <label className="text-sm">
                            <span className="mb-1 block text-xs font-medium text-ink-2">Reason for {flag.key}</span>
                            <input name="reason" required minLength={5} maxLength={500} className={INPUT_CLASS} />
                          </label>
                          <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover">
                            {verb}
                          </SubmitButton>
                        </ReviewForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      <SectionCard
        title="Dental by facility"
        titleId="dental"
        description="Turn on dental chairs, dental charts and dental booking for a clinic or hospital once it is ready. Turning it off hides the dental desks and keeps recorded dental data."
        noPadding
      >
        {dentalError ? (
          <p role="status" className="px-5 py-4 text-sm text-ink-2">{refusal(dentalError.message)}</p>
        ) : (
          <ul className="divide-y divide-line">
            {dentalFacilities.map((f) => {
              const verb = f.enabled ? "Turn off dental" : "Turn on dental";
              return (
                <li key={f.id} className="flex flex-wrap items-end justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{f.name}</div>
                    <div className="mt-0.5 text-xs text-ink-3">
                      {f.type === "hospital" ? "Hospital" : f.type === "dental" ? "Dental practice" : "Clinic"} ·{" "}
                      <span className={f.enabled ? "font-semibold text-success" : ""}>Dental {f.enabled ? "on" : "off"}</span>
                    </div>
                  </div>
                  <ReviewForm
                    action={setDentalEnabled}
                    title={`${verb} for ${f.name}`}
                    description={f.enabled ? `Dental desks disappear for ${f.name}. Recorded dental data stays.` : `${f.name} gets dental chairs, dental charts and dental booking.`}
                    confirmLabel={verb}
                    fields={[["reason", "Reason"]]}
                    className="flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="facilityId" value={f.id} />
                    <input type="hidden" name="name" value={f.name} />
                    <input type="hidden" name="enabled" value={String(!f.enabled)} />
                    <label className="text-sm">
                      <span className="mb-1 block text-xs font-medium text-ink-2">Reason</span>
                      <input name="reason" required minLength={5} maxLength={500} className={INPUT_CLASS} />
                    </label>
                    <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover">
                      {verb}
                    </SubmitButton>
                  </ReviewForm>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
