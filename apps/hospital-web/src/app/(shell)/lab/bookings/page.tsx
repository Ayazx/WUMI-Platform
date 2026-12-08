import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { QueueViewLinks } from "@/components/queue-view-links";
import { controlClass, fieldClass, labRefusals, outlineButtonClass, primaryButtonClass } from "@/components/lab/copy";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { bookingStatusLabels } from "../../../(patient)/patient/lab-tests/lab-booking.mjs";
import { labViews } from "../menu/lab-menu.mjs";
import { decideLabBooking, startAccessionFromBooking } from "./actions";

export const instant = false;

type Booking = {
  booking_id: string; status: string; mode: "walk_in" | "home_collection"; slot_start: string; self_ordered: boolean;
  accessioned: boolean; patient: { display_name: string | null; app_id: string; birth_year: number | null };
  tests: { name: string; loinc_code: string; specimen: string; service_request_id?: string }[];
  order: { service_request_id: string; ordered_by: string | null } | null;
  address: { line1: string; area: string | null; city: string; landmark: string | null; contact_phone: string } | null;
};
type Page = { items: Booking[]; next_cursor: string | null };

const filters = ["requested", "confirmed", "collected", "cancelled", "no_show"] as const;
const saved: Record<string, string> = {
  confirm: "The booking was confirmed and the patient was told.",
  decline: "The booking was declined and the patient was told.",
  no_show: "The booking was marked as missed.",
  accession: "Specimens were accessioned from the booking. Continue on the lab order.",
};
const declineReasons: Record<string, string> = {
  slot_unavailable: "That time is not available",
  area_not_served: "We do not collect in that area",
  test_unavailable: "Test not available right now",
  order_problem: "The order needs the doctor to check it",
  other: "Other reason",
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(new Date(iso));

// A visit can be marked missed only once its slot has started (D98).
function isDue(slotStart: string) {
  return Date.parse(slotStart) <= Date.now();
}

export default async function LabBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; cursor?: string; saved?: string; err?: string }>;
}) {
  const { status, cursor, saved: savedKey, err } = await searchParams;
  const filter = filters.find((f) => f === status) ?? null;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility
    ? await supabase.rpc("api_lab_list_bookings", {
        p_facility_id: facility.id, p_status: filter, p_cursor: cursor && /^\d{1,5}$/.test(cursor) ? cursor : null, p_limit: 50,
      })
    : null;
  const page = result?.data as Page | undefined;

  return (
    <div className="space-y-5">
      <PageHeader kicker="Laboratory" title="Patient bookings" subtitle={facility?.name} backHref="/lab" backLabel="Back to lab orders" />
      <QueueViewLinks label="Lab desk" views={labViews("bookings")} />
      {savedKey && Object.hasOwn(saved, savedKey) && <Banner>{saved[savedKey]}</Banner>}
      {err && <Banner tone="danger">{labRefusals[err] ?? refusal(err)}</Banner>}
      <nav aria-label="Filter bookings" className="flex flex-wrap gap-2 text-sm">
        <Link href="/lab/bookings" aria-current={filter === null ? "page" : undefined}
          className={`${outlineButtonClass} inline-flex min-h-11 items-center ${filter === null ? "bg-hover" : ""}`}>Open first</Link>
        {filters.map((f) => (
          <Link key={f} href={`/lab/bookings?status=${f}`} aria-current={filter === f ? "page" : undefined}
            className={`${outlineButtonClass} inline-flex min-h-11 items-center ${filter === f ? "bg-hover" : ""}`}>{bookingStatusLabels[f]}</Link>
        ))}
      </nav>

      {!facility || !page ? (
        <Banner tone="warn">{result?.error ? refusal(result.error.message) : "Choose a laboratory where you hold a lab role to see patient bookings."}</Banner>
      ) : page.items.length === 0 ? (
        <EmptyState title="No bookings here" description="When patients book a visit or home collection at this lab, the requests appear here to confirm." />
      ) : (
        <SectionCard title="Bookings" titleId="bookings-list">
          <ul className="divide-y divide-line">
            {page.items.map((b) => (
              <li key={b.booking_id} className="grid gap-3 py-4 lg:grid-cols-[2fr_1fr]">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-ink">{b.patient.display_name ?? "Patient"} <span className="font-mono text-xs text-ink-3">{b.patient.app_id}</span>
                    {b.patient.birth_year ? <span className="text-ink-3"> · born {b.patient.birth_year}</span> : null}</p>
                  <p className="text-ink-2">{b.tests.map((t) => `${t.name} (${t.specimen})`).join(", ")}</p>
                  <p className="text-ink-3">
                    {when(b.slot_start)} · {b.mode === "home_collection" ? "Home collection" : "Lab visit"} ·{" "}
                    {b.order ? `Order by ${b.order.ordered_by ?? "a doctor"}` : "Booked without an order"} ·{" "}
                    <span className="font-medium text-ink-2">{bookingStatusLabels[b.status] ?? b.status}</span>
                  </p>
                  {b.address && (
                    <p className="mt-1 text-ink-2">
                      {[b.address.line1, b.address.area, b.address.city].filter(Boolean).join(", ")}
                      {b.address.landmark ? ` (${/^near\b/i.test(b.address.landmark) ? "" : "near "}${b.address.landmark})` : ""} · {b.address.contact_phone}
                    </p>
                  )}
                  {b.order && b.accessioned && (
                    <Link href={`/lab/${b.order.service_request_id}`} className="mt-1 inline-block font-semibold text-accent-ink underline">Open lab order</Link>
                  )}
                  {!b.order && b.accessioned && b.tests.filter((t) => t.service_request_id).map((t) => (
                    <Link key={t.service_request_id} href={`/lab/${t.service_request_id}`} className="mt-1 me-3 inline-block font-semibold text-accent-ink underline">
                      Open lab order: {t.name}
                    </Link>
                  ))}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {b.status === "requested" && (
                    <>
                      <form action={decideLabBooking.bind(null, b.booking_id, "confirm")}>
                        <input type="hidden" name="request" value={randomUUID()} />
                        <SubmitButton className={`${primaryButtonClass} min-h-11`}>Confirm</SubmitButton>
                      </form>
                      <form action={decideLabBooking.bind(null, b.booking_id, "decline")} className="grid gap-2">
                        <input type="hidden" name="request" value={randomUUID()} />
                        <label className={fieldClass}><span className="sr-only">Reason to decline</span>
                          <select name="reason" required defaultValue="" className={controlClass}>
                            <option value="" disabled>Reason to decline</option>
                            {Object.entries(declineReasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </label>
                        <SubmitButton className={`${outlineButtonClass} min-h-11`}>Decline</SubmitButton>
                      </form>
                    </>
                  )}
                  {b.status === "confirmed" && (
                    <>
                      <form action={startAccessionFromBooking.bind(null, b.booking_id)}>
                        <input type="hidden" name="request" value={randomUUID()} />
                        <SubmitButton className={`${primaryButtonClass} min-h-11`}>Sample taken: accession</SubmitButton>
                      </form>
                      {isDue(b.slot_start) && (
                        <form action={decideLabBooking.bind(null, b.booking_id, "no_show")}>
                          <input type="hidden" name="request" value={randomUUID()} />
                          <SubmitButton className={`${outlineButtonClass} min-h-11`}>Mark as missed</SubmitButton>
                        </form>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {page.next_cursor && (
            <Link href={`/lab/bookings?${new URLSearchParams({ ...(filter ? { status: filter } : {}), cursor: page.next_cursor })}`}
              className="mt-3 inline-block text-sm font-semibold text-accent-ink underline">More bookings</Link>
          )}
        </SectionCard>
      )}
    </div>
  );
}
