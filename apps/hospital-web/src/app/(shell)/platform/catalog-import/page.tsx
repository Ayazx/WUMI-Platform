import tableStyles from "@/components/ui/desk-table.module.css";
import { Ban, PackageSearch, ShieldAlert } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { readFacilities } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { withdrawCatalogRelease } from "./actions";
import { catalogRefusal } from "./copy";
import { CatalogImportForm } from "./import-form";

export const instant = false;

type Release = {
  id: string;
  country_code: string;
  authority: string;
  source_url: string;
  source_version: string;
  verified_at: string;
  valid_until: string;
  withdrawn_at: string | null;
  product_count: number;
};
type Run = {
  id: string;
  country_code: string;
  authority: string;
  source_version: string;
  payload_sha256: string;
  row_count: number;
  error_count: number;
  status: string;
  created_at: string;
};

const stamp = (value: string | null | undefined) => (value ? value.slice(0, 16).replace("T", " ") : "—");
const short = (digest: string) => `${digest.slice(0, 12)}…`;
const TH = "px-4 py-3 font-medium";
const TD = "px-4 py-3 text-ink-2";

export default async function CatalogImportPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const facilities = await readFacilities(supabase);
  const header = (
    <PageHeader
      kicker="Super Admin Governance"
      title="Medication catalog import"
      subtitle="Install a verified national registry snapshot after a checksum-pinned dry run, or withdraw a bad feed."
    />
  );

  if (!facilities.some((f) => f.role === "super_admin")) {
    return (
      <div className="space-y-6">
        {header}
        <SectionCard>
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="Catalog import is restricted"
            description="Only platform super administrators can install or withdraw a national medication catalog."
            actionHref="/"
            actionLabel="Return to workspace"
          />
        </SectionCard>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("api_list_medication_catalog_imports");
  const releases: Release[] = Array.isArray(data?.releases) ? data.releases : [];
  const runs: Run[] = Array.isArray(data?.runs) ? data.runs : [];
  const live = releases.filter((r) => !r.withdrawn_at);

  return (
    <div className="space-y-8">
      {header}
      <div className="space-y-3">
        {sp.err && <Banner tone="warn">{catalogRefusal(sp.err)}</Banner>}
        {sp.ok === "withdrawn" && (
          <Banner tone="warn">
            The release was withdrawn. Prescribing in that country is closed until a corrected snapshot is published.
          </Banner>
        )}
        {error && <Banner tone="warn">{catalogRefusal(error.message)}</Banner>}
      </div>

      <SectionCard title="Install a verified snapshot" titleId="catalog-import-heading">
        <CatalogImportForm />
      </SectionCard>

      <SectionCard
        title="Live releases"
        titleId="catalog-live-heading"
        description="Withdrawing is an immediate kill-switch. It never falls back to an older release."
      >
        {error ? (
          <p role="status" className="text-sm text-ink-2">Releases could not be loaded.</p>
        ) : live.length === 0 ? (
          <EmptyState
            icon={<PackageSearch className="h-5 w-5" aria-hidden="true" />}
            title="No live catalog"
            description="Every country is fail-closed: prescribers see the catalog as unavailable until a verified snapshot is published."
          />
        ) : (
          <ul className="space-y-4">
            {live.map((release) => (
              <li key={release.id} className="rounded-[var(--radius-md)] border border-line bg-sunken/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-ink">
                      {release.country_code} · {release.authority} · {release.source_version}
                    </h3>
                    <p className="mt-1 break-all text-xs text-ink-3">{release.source_url}</p>
                  </div>
                  <StatusBadge status="active" />
                </div>
                <dl className="mt-3 grid gap-3 text-xs text-ink-3 sm:grid-cols-3">
                  <div>
                    <dt>Products</dt>
                    <dd className="mt-1 font-mono tabular-nums text-ink-2">{release.product_count}</dd>
                  </div>
                  <div>
                    <dt>Verified (UTC)</dt>
                    <dd className="mt-1 font-mono tabular-nums text-ink-2">{stamp(release.verified_at)}</dd>
                  </div>
                  <div>
                    <dt>Valid until (UTC)</dt>
                    <dd className="mt-1 font-mono tabular-nums text-ink-2">{stamp(release.valid_until)}</dd>
                  </div>
                </dl>
                <details className="mt-4 border-t border-line pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-danger">
                    Withdraw {release.country_code} release {release.source_version}
                  </summary>
                  <form action={withdrawCatalogRelease} className="mt-3 space-y-3">
                    <input type="hidden" name="releaseId" value={release.id} />
                    <label className="grid gap-1.5 text-sm font-medium text-ink-2">
                      Reason (recorded in the audit log)
                      <textarea
                        name="reason"
                        required
                        minLength={10}
                        maxLength={600}
                        rows={2}
                        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-accent-ink"
                      />
                    </label>
                    <label className="flex items-start gap-2 text-sm text-ink">
                      <input type="checkbox" name="confirm" required className="mt-1" />
                      <span>
                        I understand prescribing and stock receipt in {release.country_code} stop until a corrected
                        snapshot is published.
                      </span>
                    </label>
                    <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      <span>Withdraw release</span>
                    </SubmitButton>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Import history" titleId="catalog-runs-heading" description="The latest 50 dry runs, publishes and rollbacks." noPadding>
        {error || runs.length === 0 ? (
          <p className="p-4 text-sm text-ink-2">{error ? "History could not be loaded." : "No imports yet."}</p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Import history table">
            <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
              <caption className="sr-only">Medication catalog import runs</caption>
              <thead>
                <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                  <th scope="col" className={TH}>When (UTC)</th>
                  <th scope="col" className={TH}>Source</th>
                  <th scope="col" className={TH}>Rows</th>
                  <th scope="col" className={TH}>Problems</th>
                  <th scope="col" className={TH}>File SHA-256</th>
                  <th scope="col" className={TH}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td data-label="When (UTC)" className={`${TD} font-mono tabular-nums`}>{stamp(run.created_at)}</td>
                    <td data-label="Source" data-wide className={TD}>
                      {run.country_code} · {run.authority} · {run.source_version}
                    </td>
                    <td data-label="Rows" className={`${TD} font-mono tabular-nums`}>{run.row_count}</td>
                    <td data-label="Problems" className={`${TD} font-mono tabular-nums`}>{run.error_count}</td>
                    <td data-label="File SHA-256" className={`${TD} font-mono text-xs`}>
                      <span title={run.payload_sha256}>{short(run.payload_sha256)}</span>
                    </td>
                    <td data-label="Status" className={TD}>
                      <StatusBadge status={run.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
