import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelOnlineDentalVisit, commitOnlineDentalSlot } from "./actions";

type Slot = { start: string; end: string; start_local: string; end_local: string };
type Appointment = { id: string; start_time: string };
const field = "rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-sm text-ink";
const action = "rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg";

export default async function OnlineDentalCalendar({ params, searchParams }: {
  params: Promise<{ facility: string; task: string }>;
  searchParams: Promise<{ date?: string; appointment?: string; receipt?: string; failed?: string }>;
}) {
  const [{ facility, task }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(facility)) notFound();
  if (task !== "book" && task !== "move" && task !== "cancel") notFound();
  const requestedDate = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : null;
  const supabase = await createServerSupabase();
  const [calendar, receipt] = await Promise.all([
    supabase.rpc("api_my_online_dental_calendar", { p_organization_id: facility, p_date: requestedDate }),
    query.receipt && /^[a-f0-9-]{36}$/i.test(query.receipt)
      ? supabase.from("appointments").select("id,status").eq("organization_id", facility)
          .eq("id", query.receipt).eq("status", task === "cancel" ? "cancelled" : "booked").maybeSingle()
      : null,
  ]);
  const { data, error } = calendar;
  const hasReceipt = Boolean(receipt?.data && !receipt.error);
  const slots: Slot[] = data?.slots ?? [];
  const visits: Appointment[] = data?.upcoming ?? [];
  const selected = visits.find(visit => visit.id === query.appointment);
  const dateLabel = (value: string) => new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium", timeStyle: "short", timeZone: data?.timezone ?? "UTC",
  }).format(new Date(value));

  return (
    <div className="space-y-5">
      <PageHeader title={task === "move" ? "Move a dental visit" : task === "cancel" ? "Cancel a dental visit" : "Book a dental visit"}
        subtitle={data?.facility} backHref="/patient/appointments" backLabel="My appointments" />
      {hasReceipt ? <Banner>{task === "move" ? "Your appointment was moved." : task === "cancel" ? "Your appointment was cancelled." : "Your appointment was booked."} <Link className="underline" href="/patient/appointments">View appointments</Link></Banner> : null}
      {query.failed === "1" && <Banner tone="warn">Wumi could not save the change. Check your appointments before trying again.</Banner>}
      {error || data?.ok !== true ? (
        <SectionCard>
          <p>{data?.reason === "link_patient" ? "Link your patient profile before booking." : "This calendar or date is unavailable."}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {data?.reason === "link_patient" ? <Link className={field} href="/patient/profile">Open profile</Link> :
              <Link className={field} href={`/patient/appointments/self-service/${facility}/${task}`}>Choose a date</Link>}
            <Link className={field} href="/patient/messages">Contact the care team</Link>
          </div>
        </SectionCard>
      ) : task === "cancel" ? (
        <SectionCard title="Appointments you can cancel">
          {visits.length === 0 ? <p>No visits can be cancelled on this calendar. Open My appointments to see other visits.</p> : (
            <ul className="divide-y divide-line">
              {visits.map(visit => (
                <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={visit.id}>
                  <p>{dateLabel(visit.start_time)}</p>
                  <form action={cancelOnlineDentalVisit.bind(null, facility)}>
                    <input type="hidden" name="appointment" value={visit.id} />
                    <SubmitButton className={field}>Confirm cancellation for {dateLabel(visit.start_time)}</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      ) : (
        <>
          <SectionCard title="Availability">
            {task === "move" && visits.length === 0 ? <p>No appointments can be moved online with this team. Open your appointments or contact reception.</p> : (
              <form className="flex flex-wrap items-end gap-3" method="get">
                {task === "move" && <label className="grid gap-1 text-sm">Appointment to move
                  <select className={field} name="appointment" required defaultValue={selected?.id ?? ""}>
                    <option value="">Choose an appointment</option>
                    {visits.map(visit => <option key={visit.id} value={visit.id}>{dateLabel(visit.start_time)}</option>)}
                  </select>
                </label>}
                <label className="grid gap-1 text-sm">Clinic date
                  <input className={field} type="date" name="date" defaultValue={data.date} min={data.today} required />
                </label>
                <button className={action}>Check availability</button>
              </form>
            )}
          </SectionCard>
          {!hasReceipt && (task === "book" || selected) && (
            <SectionCard title="Available times" description={data.timezone}>
              {slots.length === 0 ? <p>No times are available on this date. Choose another day.</p> : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {slots.map(slot => (
                    <li key={slot.start}>
                      <form action={commitOnlineDentalSlot.bind(null, facility, task)}>
                        <input type="hidden" name="date" value={data.date} />
                        <input type="hidden" name="appointment" value={selected?.id ?? ""} />
                        <input type="hidden" name="request" value={randomUUID()} />
                        <input type="hidden" name="start" value={slot.start} />
                        <input type="hidden" name="end" value={slot.end} />
                        <SubmitButton className={field}>{task === "move" ? "Confirm move to" : "Confirm booking at"} {slot.start_local} · {data.date}</SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
