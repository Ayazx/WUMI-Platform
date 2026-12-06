import tableStyles from "@/components/ui/desk-table.module.css";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type Item = {
  id: string;
  submitted_at: string;
  practice_type: "medical" | "dental";
  name_on_register: string;
  pmdc_registration_no: string;
  specialty_codes: string[];
  status: string;
  age_hours: number;
  awaiting_second_approval?: boolean;
};

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "approved", label: "Approved" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
];

export default async function PractitionerVerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; cursor?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const status = FILTERS.some((f) => f.value === sp.status) ? sp.status! : "open";
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_list_practitioner_verifications", {
    p_status: status,
    p_cursor: sp.cursor ?? null,
    p_limit: 25,
  });
  const items = ((data as { items?: Item[] } | null)?.items ?? []) as Item[];
  const nextCursor = (data as { next_cursor?: string | null } | null)?.next_cursor ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Super Admin Governance"
        title="Practitioner verifications"
        subtitle="Solo doctors and dentists waiting for a PMDC register check. Approving one sets up their practice."
      />
      {(sp.err || error) && <Banner tone="warn">{refusal(sp.err ?? error?.message)}</Banner>}
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={`/platform/practitioner-verifications?status=${f.value}`}
            aria-current={f.value === status ? "page" : undefined}
            className={`rounded-[var(--radius-sm)] border px-3 py-1.5 text-sm ${f.value === status ? "border-accent-ink bg-accent-surface text-accent-ink" : "border-line-strong text-ink-2 hover:bg-hover"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <SectionCard noPadding>
        {error ? (
          <p role="status" className="p-5 text-sm text-ink-3">The queue could not be loaded.</p>
        ) : items.length === 0 ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />} title="Nothing here" description="No applications with this status." />
        ) : (
          <div className="overflow-x-auto">
            <table className={tableStyles.table}>
              <thead>
                <tr>
                  <th scope="col">Name on register</th>
                  <th scope="col">PMDC no.</th>
                  <th scope="col">Practice</th>
                  <th scope="col">Specialties</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link href={`/platform/practitioner-verifications/${item.id}`} className="font-medium text-accent-ink hover:underline">
                        {item.name_on_register}
                      </Link>
                    </td>
                    <td className="font-mono">{item.pmdc_registration_no}</td>
                    <td>{item.practice_type === "dental" ? "Dental" : "Medical"}</td>
                    <td>{item.specialty_codes.join(", ")}</td>
                    <td className="tabular-nums">{item.age_hours < 48 ? `${item.age_hours} h` : `${Math.floor(item.age_hours / 24)} d`}</td>
                    <td>
                      <StatusBadge status={item.status} />
                      {item.awaiting_second_approval && <span className="ms-2 text-xs text-warn">Needs second approval</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      {nextCursor && (
        <Link href={`/platform/practitioner-verifications?status=${status}&cursor=${encodeURIComponent(nextCursor)}`} className="text-sm font-medium text-accent-ink hover:underline">
          Older applications
        </Link>
      )}
    </div>
  );
}
