import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { controlClass, fieldClass, outlineButtonClass } from "@/components/pharmacy/copy";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelLabBooking } from "../actions";
import { bookingStatusLabels, cancelReasons, formatPrice } from "../lab-booking.mjs";
import { whenText, type MyBookings } from "../types";

export const instant = false;

const notices: Record<string, string> = {
  booked: "Your booking request was sent. The lab will confirm the time.",
  cancelled: "Your booking was cancelled.",
};
const reasonText: Record<string, string> = {
  slot_unavailable: "The lab could not take that time. Book another time.",
  area_not_served: "The lab does not collect samples in that area.",
  test_unavailable: "The lab cannot do this test right now.",
  order_problem: "The lab needs your doctor to check the order.",
};

export default async function LabBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { bookingId } = await params;
  const { ok, err } = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_list_my_lab_bookings", { p_patient_id: null });
  if (error) throw new Error("lab_bookings_unavailable");
  const booking = (data as MyBookings).items.find((b) => b.booking_id === bookingId);
  if (!booking) notFound();
  const released = booking.tests.some((t) => t.result);
  const cancellable = booking.status === "requested" || booking.status === "confirmed";
  // A booking that ended before collection has no result coming (Matrix D97).
  const closed = ["cancelled", "declined", "no_show"].includes(booking.status);

  return (
    <div className="space-y-5">
      <PageHeader kicker="Lab booking" title={booking.tests.map((t) => t.name).join(", ")}
        subtitle={`${booking.lab.name} · ${bookingStatusLabels[booking.status] ?? booking.status}`}
        backHref="/patient/lab-tests" backLabel="Back to lab tests" />
      {ok && notices[ok] && <Banner>{notices[ok]}</Banner>}
      {err && <Banner tone="danger">{refusal(err)}</Banner>}

      {booking.needs_prompt_care && (
        <div role="alert" className="flex gap-3 rounded-[var(--radius-md)] border border-danger/35 bg-danger-surface p-4 text-danger">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">A result needs prompt medical attention.</p>
            <p className="text-sm">Contact a doctor today. If you feel very unwell, go to the nearest emergency department now.</p>
          </div>
        </div>
      )}

      <SectionCard title="Details" titleId="details">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-ink-3">When</dt><dd className="font-medium text-ink">{whenText(booking.slot_start)}</dd></div>
          <div><dt className="text-ink-3">How</dt><dd className="font-medium text-ink">
            {booking.mode === "home_collection"
              ? `Home collection${booking.home_collection_fee_minor !== null ? ` (visit fee ${formatPrice(booking.home_collection_fee_minor)})` : ""}`
              : "Visit the lab"}</dd></div>
          <div><dt className="text-ink-3">Lab</dt><dd><Link href={`/labs/${booking.lab.slug}`} className="font-medium text-accent-ink underline">{booking.lab.name}</Link></dd></div>
          <div><dt className="text-ink-3">Order</dt><dd className="font-medium text-ink">{booking.self_ordered ? "Booked without a doctor's order" : "From your doctor's order"}</dd></div>
        </dl>
        {booking.status === "cancelled" && booking.status_reason && reasonText[booking.status_reason] && (
          <p className="mt-3 text-sm text-ink-2">{reasonText[booking.status_reason]}</p>
        )}
      </SectionCard>

      <SectionCard title="Tests and results" titleId="results">
        <ul className="divide-y divide-line">
          {booking.tests.map((t) => (
            <li key={t.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="font-medium text-ink">{t.name} <span className="text-ink-3">· {t.specimen}</span></span>
              <span className="text-ink-2">{t.result ? "Result ready" : booking.status === "collected" ? "Waiting for result" : closed ? "No sample taken" : "Not collected yet"}</span>
            </li>
          ))}
        </ul>
        {released && (
          <p className="mt-3 text-sm"><Link href="/patient/reports" className="font-semibold text-accent-ink underline">Open my lab reports</Link></p>
        )}
        {booking.self_ordered && !closed && (
          <div className="mt-4 rounded-[var(--radius-sm)] border border-line bg-sunken p-3 text-sm text-ink-2">
            <p className="font-semibold text-ink">Discuss your result with a doctor</p>
            <p>A lab result alone is not a diagnosis. A doctor can explain what it means for you.</p>
            <Link href="/patient/find-care" className="mt-2 inline-flex min-h-11 items-center font-semibold text-accent-ink underline">Find a doctor</Link>
          </div>
        )}
      </SectionCard>

      {cancellable && (
        <SectionCard title="Cancel this booking" titleId="cancel">
          <form action={cancelLabBooking.bind(null, booking.booking_id)} className="grid gap-3 sm:max-w-sm">
            <input type="hidden" name="request" value={randomUUID()} />
            <label className={fieldClass}>Reason
              <select name="reason" defaultValue="cannot_attend" className={controlClass}>
                {Object.entries(cancelReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
            <SubmitButton className={`${outlineButtonClass} min-h-11`}>Cancel booking</SubmitButton>
          </form>
        </SectionCard>
      )}
    </div>
  );
}
