import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type DeferredIntake = {
  patient_id: string;
  app_id?: string;
  display_name?: string;
  appointment_start?: string;
  arrived_at?: string;
  intake_progress_pct: number;
};

const CURSOR_RE = /^[0-9T:.+\- ]{10,40}\|[0-9a-f-]{36}$/i;

export default async function ReceptionIntakeListPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const sp = await searchParams;
  const cursor = sp.cursor && CURSOR_RE.test(sp.cursor) ? sp.cursor : null;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const res = facility
    ? await supabase.rpc("api_list_deferred_intakes", { p_facility_id: facility.organization_id, p_cursor: cursor, p_limit: 25 })
    : null;
  const data = res?.data as { items?: DeferredIntake[]; next_cursor?: string | null } | null;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Front desk"
        title="Patient intake"
        subtitle="Patients booked here in the next 7 days, or waiting now, who asked for help with their health history."
      />
      {!facility && <Banner tone="warn">Choose a facility first.</Banner>}
      {res?.error && <Banner tone="warn">{refusal(res.error.message)}</Banner>}
      {facility && !res?.error && (
        <SectionCard noPadding title="Intake requested at visit" titleId="deferred-intakes">
          {items.length === 0 ? (
            <EmptyState title="No one is waiting for intake help" description="Patients who choose “my doctor will help me” appear here once they book or arrive." />
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs text-ink-3">
                <tr>
                  <th scope="col" className="px-5 py-2 font-medium">Patient</th>
                  <th scope="col" className="px-5 py-2 font-medium">Visit</th>
                  <th scope="col" className="px-5 py-2 font-medium">Progress</th>
                  <th scope="col" className="px-5 py-2"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((r) => (
                  <tr key={r.patient_id}>
                    <td className="px-5 py-2.5 text-ink">
                      {r.display_name ?? "Name not recorded"}
                      {r.app_id && <span className="ml-2 font-mono text-xs text-ink-3">{r.app_id}</span>}
                    </td>
                    <td className="px-5 py-2.5 text-ink-2">
                      {r.arrived_at ? "In waiting room" : r.appointment_start
                        ? new Date(r.appointment_start).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })
                        : "—"}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-xs tabular-nums text-ink-2">{r.intake_progress_pct}%</td>
                    <td className="px-5 py-2.5 text-right">
                      <Link href={`/reception/intake/${r.patient_id}`} className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline">
                        {r.intake_progress_pct > 0 ? "Continue" : "Start"} intake
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data?.next_cursor && (
            <div className="border-t border-line px-5 py-3">
              <Link href={`/reception/intake?cursor=${encodeURIComponent(data.next_cursor)}`} className="text-sm font-semibold text-accent-ink underline">
                Next page
              </Link>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
