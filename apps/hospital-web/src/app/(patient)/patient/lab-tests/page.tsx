import Link from "next/link";
import { FlaskConical, Search } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { bookingStatusLabels } from "./lab-booking.mjs";
import { whenText, type MyBookings, type PendingOrders } from "./types";

export const instant = false;

const linkButton =
  "inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";

export default async function PatientLabTestsPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const supabase = await createServerSupabase();
  const [ordersRes, bookingsRes] = await Promise.all([
    supabase.rpc("api_list_my_pending_lab_orders", { p_patient_id: null }),
    supabase.rpc("api_list_my_lab_bookings", { p_patient_id: null }),
  ]);
  const orders = (ordersRes.data as PendingOrders | null)?.items ?? [];
  const bookings = bookingsRes.data as MyBookings | null;
  const open = bookings?.booking_open === true;
  const readError = ordersRes.error ?? bookingsRes.error;

  return (
    <div className="space-y-5">
      <PageHeader kicker="Care and bills" title="Lab tests"
        subtitle="Book the tests your doctor ordered at a lab near you, or have a sample collected at home."
        actions={<Link href="/find-care/labs" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink underline">
          <Search className="h-4 w-4" aria-hidden="true" />Find a lab</Link>} />
      {err && <Banner tone="danger">{refusal(err)}</Banner>}
      {readError && <Banner tone="danger">{refusal(readError.message)}</Banner>}
      {!open && (
        <Banner tone="warn">Online lab booking is not open yet. You can still see the tests your doctor ordered and take the order to any Wumi lab.</Banner>
      )}

      <SectionCard title="Tests your doctor ordered" titleId="ordered">
        {orders.length === 0 ? (
          <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />} title="No tests waiting"
            description="When a doctor orders a lab test for you, it appears here so you can book it at a lab." />
        ) : (
          <ul className="divide-y divide-line">
            {orders.map((o) => (
              <li key={o.service_request_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{o.test_display ?? "Lab test"}</p>
                  <p className="text-sm text-ink-3">
                    {o.ordered_by ? `Ordered by ${o.ordered_by}` : "Ordered by your doctor"} on {whenText(o.ordered_at)}
                    {o.target_lab ? ` · for ${o.target_lab.name}` : ""}
                  </p>
                </div>
                {o.booking ? (
                  <Link href={`/patient/lab-tests/${o.booking.booking_id}`} className="text-sm font-semibold text-accent-ink underline">
                    {bookingStatusLabels[o.booking.status] ?? "Booked"}: view booking</Link>
                ) : open ? (
                  <Link href={`/patient/lab-tests/book?order=${o.service_request_id}`} className={linkButton}>Book at a lab</Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="My lab bookings" titleId="bookings">
        {!bookings || bookings.items.length === 0 ? (
          <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />} title="No lab bookings yet"
            description="Your lab visits and home collections will show here, with their results once the lab releases them." />
        ) : (
          <ul className="divide-y divide-line">
            {bookings.items.map((b) => (
              <li key={b.booking_id} className="py-3">
                <Link href={`/patient/lab-tests/${b.booking_id}`} className="block rounded-[var(--radius-sm)] hover:bg-hover focus-visible:outline-2">
                  <p className="font-semibold text-ink">{b.tests.map((t) => t.name).join(", ")}</p>
                  <p className="text-sm text-ink-3">
                    {b.lab.name} · {b.mode === "home_collection" ? "Home collection" : "Lab visit"} · {whenText(b.slot_start)} ·{" "}
                    <span className="font-medium text-ink-2">{bookingStatusLabels[b.status] ?? b.status}</span>
                  </p>
                  {b.needs_prompt_care && <p className="mt-1 text-sm font-semibold text-danger">A result needs prompt medical attention. Open this booking.</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
