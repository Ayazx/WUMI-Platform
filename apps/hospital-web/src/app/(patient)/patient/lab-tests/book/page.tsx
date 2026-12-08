import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { controlClass, fieldClass, primaryButtonClass } from "@/components/pharmacy/copy";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { bookLabVisit } from "../actions";
import { formatPrice } from "../lab-booking.mjs";
import type { MyBookings, PendingOrders } from "../types";

export const instant = false;

type LabOffering = {
  offering_id: string; name: string; loinc_code: string; specimen: string; preparation: string | null;
  price_minor: number | null; currency: string | null; home_collection: boolean; self_order_available: boolean;
};
type Lab = {
  facility_id: string; slug: string; name: string; address: { area: string | null; city: string | null };
  home_collection_areas: { city: string; areas: string[]; fee_minor: number; currency: string }[]; offerings: LabOffering[];
};
type LabCard = { slug: string; name: string; area: string | null; city: string | null; home_collection: boolean };

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slugPattern = /^[a-z0-9-]{3,80}$/;

export default async function BookLabTestPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; lab?: string; err?: string }>;
}) {
  const { order: orderParam, lab: labParam, err } = await searchParams;
  const orderId = orderParam && uuid.test(orderParam) ? orderParam : null;
  const supabase = await createServerSupabase();
  const [ordersRes, bookingsRes] = await Promise.all([
    supabase.rpc("api_list_my_pending_lab_orders", { p_patient_id: null }),
    supabase.rpc("api_list_my_lab_bookings", { p_patient_id: null }),
  ]);
  const pending = ordersRes.data as PendingOrders | null;
  const bookings = bookingsRes.data as MyBookings | null;
  const patientId = pending?.patient_id ?? bookings?.patient_id;
  const order = orderId ? pending?.items.find((o) => o.service_request_id === orderId) ?? null : null;
  const labSlug = labParam && slugPattern.test(labParam) ? labParam : order?.target_lab?.slug ?? null;

  let lab: Lab | null = null;
  let choices: LabCard[] = [];
  if (labSlug) {
    const { data } = await supabase.rpc("api_public_get_lab", { p_slug: labSlug, p_client_key: null });
    lab = (data as Lab | null) ?? null;
  } else if (!orderId || order?.loinc_code) {
    // Without a doctor's order, list the labs so the patient can choose one (Matrix D96).
    const { data } = await supabase.rpc("api_public_search_labs", {
      p_query: null, p_city: null, p_home_collection: null, p_test_code: order?.loinc_code ?? null, p_cursor: null, p_limit: 50, p_client_key: null,
    });
    choices = (data as { items: LabCard[] } | null)?.items ?? [];
  }
  const offerings = lab
    ? order ? lab.offerings.filter((o) => o.loinc_code === order.loinc_code) : lab.offerings.filter((o) => o.self_order_available)
    : [];
  const homeOk = Boolean(lab && lab.home_collection_areas.length > 0 && offerings.some((o) => o.home_collection));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());

  return (
    <div className="space-y-5">
      <PageHeader kicker="Lab tests" title={order ? `Book: ${order.test_display ?? "lab test"}` : "Book a lab test"}
        subtitle={lab ? lab.name : "Choose a lab, then a time."} backHref="/patient/lab-tests" backLabel="Back to lab tests" />
      {err && <Banner tone="danger">{refusal(err)}</Banner>}

      {bookings && !bookings.booking_open ? (
        <EmptyState title="Online lab booking is not open yet"
          description="Take your doctor's order to any Wumi lab, or check again soon." actionHref="/patient/lab-tests" actionLabel="Back to lab tests" />
      ) : !patientId ? (
        <EmptyState title="Add your details first" description="Save your name and ID in your profile so the lab knows who the sample belongs to."
          actionHref="/patient/profile" actionLabel="Open my profile" />
      ) : orderId && !order ? (
        <EmptyState title="This order is not open for booking" description="It may already be booked or collected. Check your lab tests."
          actionHref="/patient/lab-tests" actionLabel="Back to lab tests" />
      ) : !lab ? (
        <SectionCard title="Choose a lab" titleId="choose-lab"
          description={order ? "These labs offer this test on Wumi." : "Labs on Wumi. Choose one to see the tests you can book."}>
          {choices.length === 0 ? (
            <EmptyState title={order ? "No lab offers this test online yet" : "No lab takes online bookings yet"}
              description="Take your doctor's order to any lab, or check again soon."
              actionHref="/find-care/labs" actionLabel="Find a lab" />
          ) : (
            <ul className="divide-y divide-line">
              {choices.map((c) => (
                <li key={c.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-ink">{c.name}</p>
                    <p className="text-sm text-ink-3">{[c.area, c.city].filter(Boolean).join(", ")}{c.home_collection ? " · Home collection" : ""}</p>
                  </div>
                  <Link href={`/patient/lab-tests/book?${new URLSearchParams({ ...(orderId ? { order: orderId } : {}), lab: c.slug })}`}
                    className={`${primaryButtonClass} inline-flex min-h-11 items-center`}>Choose</Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      ) : offerings.length === 0 ? (
        <EmptyState title={order ? "This lab does not offer that test online" : "These tests need a doctor's order"}
          description={order ? "Choose another lab for this order." : "This lab only books tests that a doctor ordered. Ask your doctor, then book from your lab tests."}
          actionHref={order ? `/patient/lab-tests/book?order=${order.service_request_id}` : "/patient/lab-tests"}
          actionLabel={order ? "Choose another lab" : "Back to lab tests"} />
      ) : (
        <form action={bookLabVisit} className="space-y-5">
          <input type="hidden" name="request" value={randomUUID()} />
          <input type="hidden" name="patient_id" value={patientId} />
          <input type="hidden" name="facility_id" value={lab.facility_id} />
          <input type="hidden" name="lab_slug" value={lab.slug} />
          {order && <input type="hidden" name="service_request_id" value={order.service_request_id} />}

          <SectionCard title={order ? "Test" : "Choose tests"} titleId="tests">
            {!order && (
              <p className="mb-3 text-sm text-ink-2">You are booking without a doctor&apos;s order. Discuss every result with a doctor.</p>
            )}
            <fieldset className="space-y-2">
              <legend className="sr-only">Tests</legend>
              {offerings.map((o) => (
                <label key={o.offering_id} className="flex min-h-11 items-start gap-3 text-sm text-ink">
                  {order ? <input type="hidden" name="offering_id" value={o.offering_id} />
                    : <input type="checkbox" name="offering_id" value={o.offering_id} className="mt-1 h-5 w-5" />}
                  <span>
                    <span className="font-semibold">{o.name}</span>
                    <span className="text-ink-3"> · {formatPrice(o.price_minor, o.currency ?? "PKR") ?? "Price at the lab"}</span>
                    {o.preparation && <span className="block text-ink-2">How to prepare: {o.preparation}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          </SectionCard>

          <SectionCard title="Where and when" titleId="when">
            <fieldset className="mb-4 space-y-2">
              <legend className="mb-1 text-sm font-semibold text-ink">How do you want to give the sample?</legend>
              <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
                <input type="radio" name="mode" value="walk_in" defaultChecked className="h-5 w-5" />Visit the lab
              </label>
              {homeOk && (
                <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
                  <input type="radio" name="mode" value="home_collection" className="h-5 w-5" />
                  Collect at my home ({lab.home_collection_areas.map((a) => `${a.city}: ${formatPrice(a.fee_minor, a.currency)}`).join("; ")})
                </label>
              )}
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={fieldClass}>Date
                <input type="date" name="date" required min={today} className={controlClass} />
              </label>
              <label className={fieldClass}>Time (Pakistan time)
                <input type="time" name="time" required step={900} className={controlClass} />
              </label>
            </div>
            {homeOk && (
              <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
                <legend className="mb-1 text-sm font-semibold text-ink">Home address (only for home collection)</legend>
                <label className={`${fieldClass} sm:col-span-2`}>House and street
                  <input name="line1" maxLength={200} autoComplete="street-address" className={controlClass} />
                </label>
                <label className={fieldClass}>Area
                  <input name="area" maxLength={80} className={controlClass} />
                </label>
                <label className={fieldClass}>City
                  <input name="city" maxLength={80} autoComplete="address-level2" className={controlClass} />
                </label>
                <label className={fieldClass}>Nearby landmark (optional)
                  <input name="landmark" maxLength={120} className={controlClass} />
                </label>
                <label className={fieldClass}>Phone the collector can call
                  <input name="contact_phone" type="tel" maxLength={20} autoComplete="tel" className={controlClass} />
                </label>
                <p className="text-xs text-ink-3 sm:col-span-2">Only this lab can see your address, and only until the sample is collected.</p>
              </fieldset>
            )}
          </SectionCard>
          <p className="text-sm text-ink-2">The lab confirms your time. You will get a notice when it does.</p>
          <SubmitButton className={`${primaryButtonClass} min-h-11`}>Request booking</SubmitButton>
        </form>
      )}
    </div>
  );
}
