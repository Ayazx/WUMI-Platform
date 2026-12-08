import Link from "next/link";
import { CalendarCheck2, ListOrdered, Search, UserRoundCheck } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { readSchedulePatient } from "@/lib/schedule-selection";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  addDentalResource, addDentalWaitlist, bookDentalSlot, clearDentalPatient, closeDentalRecall,
  dismissDentalWaitlist, selectDentalPatient, setDentalOnlineTeam, setDentalResourceHours,
} from "./actions";
import {
  DENTAL_SCHEDULE, dentalNotice, dentalSchedulePath, readDentalFilters, type DentalFilters, type DentalPractitioner,
  type DentalRecallItem, type DentalResource, type DentalSlot, type DentalWaitlistItem,
} from "./contract";
import { findDentalPatient } from "./patient-selection";

export const instant = false;

const input = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 gap-1.5 text-sm font-medium text-ink-2";
const secondary = "inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover";
const primary = "inline-flex items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const notices: Record<string, string> = {
  resource_added: "Dental resource added.",
  resource_hours_saved: "Resource availability saved.",
  online_team_saved: "Online booking settings saved.",
  waitlist_added: "Patient added to the waitlist.",
  waitlist_dismissed: "Waitlist entry dismissed.",
  recall_closed: "Recall marked as followed up.",
};

function Fields({ facilityId, filters }: { facilityId: string; filters: DentalFilters }) {
  return <>
    <input type="hidden" name="facilityId" value={facilityId} />
    {Object.entries(filters).map(([key, value]) => (
      <input key={key} type="hidden" name={key} value={value} />
    ))}
  </>;
}

export default async function DentalSchedulePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const search = (key: string) => typeof sp[key] === "string" ? sp[key] : "";
  const requested = readDentalFilters(search);
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  if (!facility) {
    return <EmptyState title="Choose a facility" description="Choose an active facility before opening the dental schedule." />;
  }

  const { data: catalog, error: catalogError } = await supabase.rpc("api_list_dental_resources", {
    p_organization_id: facility.id,
  });
  const resources: DentalResource[] = catalog?.ok === true && Array.isArray(catalog.resources) ? catalog.resources : [];
  const enabled = !catalogError && catalog?.ok === true;
  const chairs = resources.filter((resource) => resource.kind === "chair" && resource.active !== false);
  const assistants = resources.filter((resource) => resource.kind === "assistant" && resource.active !== false);
  const providers: DentalPractitioner[] = enabled && Array.isArray(catalog.practitioners) ? catalog.practitioners : [];
  const onlineTeam: { practitioner_id: string; chair_id: string; assistant_id: string; enabled: boolean } | null =
    catalog?.ok === true ? catalog.online_team ?? null : null;
  const { data: followups, error: followupError } = enabled
    ? await supabase.rpc("api_list_dental_followups", { p_organization_id: facility.id })
    : { data: null, error: null };
  const waitlist: DentalWaitlistItem[] = Array.isArray(followups?.waitlist) ? followups.waitlist : [];
  const recalls: DentalRecallItem[] = Array.isArray(followups?.recalls) ? followups.recalls : [];
  let activeWaitlist = waitlist.find((entry) => entry.id === requested.waitlist);
  if (enabled && requested.waitlist && !activeWaitlist) {
    const { data } = await supabase.rpc("api_list_dental_followups", {
      p_organization_id: facility.id, p_waitlist_id: requested.waitlist,
    });
    activeWaitlist = Array.isArray(data?.waitlist) ? data.waitlist.find((entry: DentalWaitlistItem) => entry.id === requested.waitlist) : undefined;
  }
  const patient = enabled && !requested.waitlist ? await readSchedulePatient(supabase, facility.id, findDentalPatient) : null;
  const selectedId = <T extends { id: string },>(items: T[], requestedId?: string) =>
    requestedId ? items.find(({ id }) => id === requestedId)?.id : items[0]?.id;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: facility.timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const firstDate = activeWaitlist && activeWaitlist.on_or_after > today ? activeWaitlist.on_or_after : today;
  const filters = {
    date: requested.date ?? firstDate,
    waitlist: activeWaitlist?.id,
    practitioner: selectedId(providers, requested.practitioner),
    chair: selectedId(chairs, requested.chair),
    assistant: selectedId(assistants, requested.assistant),
  };

  const dateTooEarly = !!activeWaitlist && filters.date < firstDate;
  const { data: availability, error: slotError } = enabled && !dateTooEarly && filters.practitioner && filters.chair && filters.assistant
    ? await supabase.rpc("api_get_dental_slots", {
        p_organization_id: facility.id,
        p_practitioner_id: filters.practitioner,
        p_chair_id: filters.chair,
        p_assistant_id: filters.assistant,
        p_date: filters.date,
      })
    : { data: null, error: null };
  const slots: DentalSlot[] = availability?.ok === true && Array.isArray(availability.slots) ? availability.slots : [];
  const birthYear = patient?.birth_year ?? patient?.birth_date?.slice(0, 4);
  const fields = <Fields facilityId={facility.id} filters={Object.fromEntries(Object.entries(filters).filter(([, value]) => value))} />;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Front desk"
        title="Dental schedule"
        subtitle={`${facility.name} · ${facility.timezone}`}
        actions={<div className="flex flex-wrap gap-2">
          <Link href="/schedule/dental/lab" className={secondary}>Dental lab cases</Link>
          <Link href="/schedule/dental/followups" className={secondary}>Patient callbacks</Link>
          <Link href="/schedule" className={secondary}>General appointments</Link>
        </div>}
      />

      {search("err") && <Banner key={search("err")} tone="warn">{dentalNotice(search("err"))}</Banner>}
      {Object.hasOwn(notices, search("ok")) && <Banner>{notices[search("ok")]}</Banner>}
      {requested.waitlist && !activeWaitlist && enabled && <Banner tone="warn">{dentalNotice("waitlist_closed")}</Banner>}

      {!enabled ? (
        <EmptyState title="Dental schedule unavailable" description={dentalNotice(catalogError?.message ?? catalog?.reason)} />
      ) : (
        <>
          <SectionCard title="Patient" description="Check the patient’s identity before booking.">
            {activeWaitlist ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink">{activeWaitlist.given_name} {activeWaitlist.family_name}</p>
                  <p className="text-sm text-ink-3">{activeWaitlist.app_id} · Waitlisted from {activeWaitlist.on_or_after}</p>
                </div>
                <Link href={dentalSchedulePath({ ...filters, waitlist: undefined })} className={secondary}>Leave waitlist booking</Link>
              </div>
            ) : patient ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <UserRoundCheck aria-hidden="true" className="h-5 w-5 text-accent-ink" />
                  <div>
                    <p className="font-semibold text-ink">{patient.given_name} {patient.family_name}</p>
                    <p className="text-sm text-ink-3">{patient.app_id}{birthYear ? ` · Born ${birthYear}` : ""}</p>
                  </div>
                </div>
                <form action={clearDentalPatient}>
                  {fields}
                  <SubmitButton className={secondary}>Change patient</SubmitButton>
                </form>
              </div>
            ) : (
              <form action={selectDentalPatient} className="flex flex-wrap items-end gap-3">
                {fields}
                <label className={`${label} w-full sm:max-w-xs`}>
                  <span>Patient CNIC, App ID or card</span>
                  <input name="q" required autoComplete="off" className={input} />
                </label>
                <SubmitButton className={primary}><Search aria-hidden="true" className="h-4 w-4" /> Find patient</SubmitButton>
                {search("lookup") === "none" && <p role="status" className="w-full text-sm text-ink-2">No patient matched. Check the identifier and try again.</p>}
              </form>
            )}
          </SectionCard>

          <SectionCard title="Joint availability" description="Choose a dentist, chair and assistant for the visit.">
            <form action={DENTAL_SCHEDULE} method="get" className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {activeWaitlist && <input type="hidden" name="waitlist" value={activeWaitlist.id} />}
              <label className={label}>Date
                <input type="date" name="date" required min={firstDate} defaultValue={filters.date} className={input} />
              </label>
              <label className={label}>Dentist
                <select name="practitioner" required defaultValue={filters.practitioner ?? ""} className={input}>
                  {!filters.practitioner && <option value="">{providers.length ? "Choose a dentist" : "No dentists available"}</option>}
                  {providers?.map((p) => <option key={p.id} value={p.id}>{p.given_name} {p.family_name}</option>)}
                </select>
              </label>
              <label className={label}>Chair
                <select name="chair" required defaultValue={filters.chair ?? ""} className={input}>
                  {!filters.chair && <option value="">{chairs.length ? "Choose a chair" : "No chairs configured"}</option>}
                  {chairs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              <label className={label}>Assistant
                <select name="assistant" required defaultValue={filters.assistant ?? ""} className={input}>
                  {!filters.assistant && <option value="">{assistants.length ? "Choose an assistant" : "No assistants configured"}</option>}
                  {assistants.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              <button type="submit" className={secondary}>Check availability</button>
            </form>
          </SectionCard>

          <SectionCard
            title="Available times"
            description={filters.date}
            action={<Link href={`/queue?date=${encodeURIComponent(filters.date)}`} className={secondary}>
              <ListOrdered aria-hidden="true" className="h-4 w-4" /> Waiting room
            </Link>}
          >
            {dateTooEarly ? (
              <p role="status" className="text-sm text-warn">{dentalNotice("waitlist_before_earliest_date")}</p>
            ) : slotError || availability?.ok === false ? (
              <p role="status" className="text-sm text-warn">{dentalNotice(slotError?.message ?? availability?.reason)}</p>
            ) : slots.length ? (
              <>
                {!patient && !activeWaitlist && <p className="mb-3 text-sm text-ink-2">Select a patient to reserve a time.</p>}
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {slots.map((slot) => (
                    <li key={slot.start} className="rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2">
                      {patient || activeWaitlist ? <form action={bookDentalSlot} className="flex flex-wrap items-center justify-between gap-2">
                        {fields}
                        {patient && <input type="hidden" name="patientId" value={patient.patient_id} />}
                        <input type="hidden" name="requestId" value={crypto.randomUUID()} />
                        <input type="hidden" name="start" value={slot.start} />
                        <input type="hidden" name="end" value={slot.end} />
                        <span className="text-sm font-medium tabular-nums">{slot.start_local}–{slot.end_local}</span>
                        <SubmitButton className={primary} aria-label={`Book ${slot.start_local} to ${slot.end_local}`}>
                          <CalendarCheck2 aria-hidden="true" className="h-4 w-4" /> Book
                        </SubmitButton>
                      </form> : <span className="text-sm tabular-nums">{slot.start_local}–{slot.end_local}</span>}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState title="No times available" description={filters.chair && filters.assistant && filters.practitioner
                ? "Try a different date or combination of resources."
                : "Configure at least one chair and assistant and make sure a dentist has availability."} />
            )}
          </SectionCard>

          <SectionCard title="Waitlist" description="Offer an available slot on or after the patient’s requested date.">
            {patient && <form action={addDentalWaitlist} className="mb-4 flex flex-wrap items-end gap-3">
              {fields}
              <input type="hidden" name="patientId" value={patient.patient_id} />
              <label className={label}>Earliest appointment date
                <input type="date" name="earliest" min={today} defaultValue={today} required className={input} />
              </label>
              <SubmitButton className={secondary}>Add selected patient</SubmitButton>
            </form>}
            {followupError || followups?.ok === false ? (
              <p role="status" className="text-sm text-warn">{dentalNotice(followupError?.message ?? followups?.reason)}</p>
            ) : waitlist.length ? (
              <ul className="divide-y divide-line">
                {waitlist.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-ink">{entry.given_name} {entry.family_name}</p>
                      <p className="text-sm text-ink-3">{entry.app_id} · From {entry.on_or_after}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={dentalSchedulePath({
                        ...filters, waitlist: entry.id, date: filters.date >= entry.on_or_after && filters.date >= today
                          ? filters.date : entry.on_or_after > today ? entry.on_or_after : today,
                      })} className={secondary}>Find a slot</Link>
                      <form action={dismissDentalWaitlist}>
                        {fields}
                        <input type="hidden" name="waitlistId" value={entry.id} />
                        <SubmitButton className={secondary}>Dismiss</SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-2">No patients waiting for a slot.</p>}
          </SectionCard>

          {recalls.length > 0 && <SectionCard title="My dental recalls" description="Close a recall after completing the follow-up.">
            <ul className="divide-y divide-line">
              {recalls.map((recall) => (
                <li key={recall.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-ink">{recall.given_name} {recall.family_name}</p>
                    <p className="text-sm text-ink-3">{recall.app_id} · Due {recall.recall_due}</p>
                  </div>
                  <form action={closeDentalRecall}>
                    {fields}
                    <input type="hidden" name="stageId" value={recall.id} />
                    <SubmitButton className={secondary}>Mark followed up</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </SectionCard>}

          {catalog?.can_manage === true && chairs.length > 0 && assistants.length > 0 && providers.length > 0 && <SectionCard
            title="Online booking for patients"
            description="Patients signed in to Wumi can book, move or cancel visits with this dentist, chair and assistant.">
            <form action={setDentalOnlineTeam} className="grid gap-3 sm:grid-cols-3">
              {fields}
              <label className={label}>Dentist
                <select name="onlinePractitioner" required defaultValue={onlineTeam?.practitioner_id ?? ""} className={input}>
                  <option value="" disabled>Select dentist</option>
                  {providers.map((p) => <option key={p.id} value={p.id}>{[p.given_name, p.family_name].filter(Boolean).join(" ")}</option>)}
                </select>
              </label>
              <label className={label}>Chair
                <select name="onlineChair" required defaultValue={onlineTeam?.chair_id ?? ""} className={input}>
                  <option value="" disabled>Select chair</option>
                  {chairs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              <label className={label}>Assistant
                <select name="onlineAssistant" required defaultValue={onlineTeam?.assistant_id ?? ""} className={input}>
                  <option value="" disabled>Select assistant</option>
                  {assistants.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-ink-2 sm:col-span-3">
                <input type="checkbox" name="onlineEnabled" defaultChecked={onlineTeam?.enabled === true} /> Take online bookings
              </label>
              <div className="sm:col-span-3"><SubmitButton className={secondary}>Save online booking</SubmitButton></div>
            </form>
          </SectionCard>}

          {catalog?.can_manage === true && <SectionCard title="Dental resources">
            <form action={addDentalResource} className="flex flex-wrap items-end gap-3">
              {fields}
              <label className={label}>Resource type
                <select name="kind" className={input}>
                  <option value="chair">Chair</option>
                  <option value="assistant">Assistant</option>
                </select>
              </label>
              <label className={`${label} w-full sm:max-w-xs`}>Resource name
                <input name="label" required maxLength={100} className={input} />
              </label>
              <SubmitButton className={secondary}>Add resource</SubmitButton>
            </form>
            {resources.length > 0 && <div className="mt-4 space-y-2">
              <p className="text-sm text-ink-2">Hours use {facility.timezone}. Changes apply to future bookings and moves.</p>
              {resources.map((resource) => (
                <details key={resource.id} className="rounded-[var(--radius-sm)] border border-line px-3 py-2">
                  <summary className="cursor-pointer text-sm font-semibold text-ink">
                    {resource.label} · {resource.kind}{resource.active === false ? " · Inactive" : ""}
                  </summary>
                  <form action={setDentalResourceHours} className="mt-3 space-y-3">
                    {fields}
                    <input type="hidden" name="resourceId" value={resource.id} />
                    <label className="flex items-center gap-2 text-sm font-medium text-ink-2">
                      <input type="checkbox" name="active" defaultChecked={resource.active !== false} /> Active for new bookings
                    </label>
                    <fieldset className="flex flex-wrap gap-3">
                      <legend className="mb-1 text-sm font-medium text-ink-2">Working days</legend>
                      {weekdays.map((day, index) => (
                        <label key={day} className="flex items-center gap-1.5 text-sm text-ink">
                          <input type="checkbox" name="weekday" value={index}
                            defaultChecked={!!((resource.weekday_mask ?? 127) & (1 << index))} />
                          {day}
                        </label>
                      ))}
                    </fieldset>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className={label}>Starts at
                        <input type="time" name="starts" defaultValue={resource.starts_at_local?.slice(0, 5)} className={input} />
                      </label>
                      <label className={label}>Ends at
                        <input type="time" name="ends" defaultValue={resource.ends_at_local?.slice(0, 5)} className={input} />
                      </label>
                      {resource.kind === "chair" && <label className={label}>Cleanup minutes
                        <input type="number" name="cleanup" min={0} max={120} step={1}
                          defaultValue={resource.cleanup_minutes ?? 0} required className={input} />
                      </label>}
                    </div>
                    <p className="text-sm text-ink-2">Leave both times blank for all-day availability on working days.</p>
                    <SubmitButton className={secondary}>Save availability</SubmitButton>
                  </form>
                </details>
              ))}
            </div>}
          </SectionCard>}
        </>
      )}
    </div>
  );
}
