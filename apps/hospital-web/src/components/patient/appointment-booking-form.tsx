"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { CalendarPlus, Clock, Loader2 } from "lucide-react";
import {
  bookMyAppointment,
  fetchAvailableSlotsAction,
  type AvailableSlot,
  type PatientBookingState,
} from "@/app/(patient)/patient/appointments/actions";
import { refusal } from "@/lib/errors";
import { SubmitButton } from "@/components/ui/submit-button";

export type BookingSubject = {
  patient_id: string;
  label: string | null;
  relationship: string | null;
  is_self: boolean;
};

export type BookableProvider = {
  practitioner_id: string;
  label: string;
  specialties: string[];
  organizations: { id: string; name: string }[];
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink focus:border-accent-ink focus:outline-none";

function defaultDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function AppointmentBookingForm({
  subjects,
  providers,
  moveAppointmentId,
}: {
  subjects: BookingSubject[];
  providers: BookableProvider[];
  moveAppointmentId?: string;
}) {
  const firstProvider = providers[0] ?? null;
  const [patientId, setPatientId] = useState(subjects[0]?.patient_id ?? "");
  const [practitionerId, setPractitionerId] = useState(
    firstProvider?.practitioner_id ?? "",
  );
  const [organizationId, setOrganizationId] = useState(
    firstProvider?.organizations[0]?.id ?? "",
  );
  const [date, setDate] = useState(defaultDateStr);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [slotsChecked, setSlotsChecked] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [bookingRequestId, setBookingRequestId] = useState("");
  const [description, setDescription] = useState("");
  const [isPending, startTransition] = useTransition();
  const [, startBooking] = useTransition();
  const [booking, bookingAction, isBooking] = useActionState<PatientBookingState, FormData>(
    bookMyAppointment,
    { requestId: "", error: null, alternatives: [] },
  );

  const requestId = useRef(0);
  const currentProvider =
    providers.find((p) => p.practitioner_id === practitionerId) ?? null;
  const orgOptions = currentProvider?.organizations ?? [];

  function handleProviderChange(nextId: string) {
    setPractitionerId(nextId);
    const prov = providers.find((p) => p.practitioner_id === nextId);
    setOrganizationId(prov?.organizations[0]?.id ?? "");
    clearTimes();
  }

  function clearTimes() {
    requestId.current += 1;
    setSlots([]);
    setSlotsChecked(false);
    setSelectedSlot("");
    setBookingRequestId("");
    setSlotsError(null);
  }

  function handleLoadSlots() {
    clearTimes();
    const id = requestId.current;
    startTransition(async () => {
      try {
        const res = await fetchAvailableSlotsAction(
          practitionerId,
          organizationId,
          date,
        );
        if (requestId.current !== id) return;
        setSlots(res.slots);
        setSlotsError(res.error);
        setSlotsChecked(true);
      } catch {
        if (requestId.current === id)
          setSlotsError("Available times could not be loaded. Try again.");
      }
    });
  }

  if (providers.length === 0) {
    return (
      <p className="text-xs leading-relaxed text-ink-3">
        No clinicians currently have open booking templates published. Ask your
        clinic reception desk to schedule your visit, and it will appear
        automatically on this screen.
      </p>
    );
  }

  const matchingFailure = booking.requestId === bookingRequestId && booking.error;
  const timeConflict = matchingFailure === "slot_taken" || matchingFailure === "not_bookable";
  const allSlots = timeConflict ? booking.alternatives : slots;
  const openSlots = allSlots.filter((slot) => !slot.taken);
  const bookedCount = allSlots.length - openSlots.length;

  const chosen = openSlots.find(
    (slot) => slot.start + "|" + slot.end === selectedSlot,
  );
  const subject = subjects.find((item) => item.patient_id === patientId);

  return (
    // Dispatched by hand: a form `action` resets the form after a refusal, and the reset showed the first
    // clinician in the list above the chosen clinician's alternative times (FB-D56).
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startBooking(() => bookingAction(data));
      }}
    >
      <fieldset disabled={isBooking} className="min-w-0 space-y-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-4">
        {subjects.length > 1 ? (
          <div>
            <label
              htmlFor="bookingSubject"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Booking for
            </label>
            <select
              id="bookingSubject"
              name="patientId"
              value={patientId}
              onChange={(e) => {
                setPatientId(e.target.value);
                if (selectedSlot) setBookingRequestId(crypto.randomUUID());
              }}
              className={INPUT_CLASS}
            >
              {subjects.map((sub) => (
                <option key={sub.patient_id} value={sub.patient_id}>
                  {sub.is_self
                    ? `${sub.label ?? "Yourself"} (You)`
                    : `${sub.label ?? "Dependent"}${sub.relationship ? ` · ${sub.relationship}` : ""}`}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <input type="hidden" name="patientId" value={patientId} />
        )}

        <div>
          <label
            htmlFor="bookingProvider"
            className="mb-1.5 block text-xs font-medium text-ink-2"
          >
            Clinician
          </label>
          <select
            id="bookingProvider"
            name="practitionerId"
            value={practitionerId}
            onChange={(e) => handleProviderChange(e.target.value)}
            className={INPUT_CLASS}
          >
            {providers.map((p) => (
              <option key={p.practitioner_id} value={p.practitioner_id}>
                {p.label}
                {p.specialties.length > 0 ? ` — ${p.specialties[0]}` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label
            htmlFor="bookingOrg"
            className="mb-1.5 block text-xs font-medium text-ink-2"
          >
            Clinic / Hospital
          </label>
          <select
            id="bookingOrg"
            name="organizationId"
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              clearTimes();
            }}
            className={INPUT_CLASS}
          >
            {orgOptions.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
          {/* A long clinic name cannot fit a phone-width select; repeat it so the patient sees where they book. */}
          {(orgOptions.find((org) => org.id === organizationId)?.name.length ?? 0) > 28 && (
            <p className="mt-1 text-xs text-ink-2 sm:hidden">{orgOptions.find((org) => org.id === organizationId)?.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="bookingDate"
            className="mb-1.5 block text-xs font-medium text-ink-2"
          >
            Preferred date
          </label>
          <div className="grid gap-2">
            <input
              id="bookingDate"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                clearTimes();
              }}
              className={`${INPUT_CLASS} min-w-0 font-mono tabular-nums`}
            />
            <button
              type="button"
              onClick={handleLoadSlots}
              disabled={
                isPending || !practitionerId || !organizationId || !date
              }
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hover disabled:opacity-50 sm:justify-self-end"
            >
              {isPending ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Clock className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
              )}
              <span>Find slots</span>
            </button>
          </div>
        </div>
      </div>

      {slotsError && (
        <p
          role="status"
          className="rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-3 py-2 text-xs text-warn"
        >
          {slotsError}
        </p>
      )}

      {matchingFailure && (
        <p role="status" className="rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-3 py-2 text-xs text-warn">
          {refusal(matchingFailure)}
        </p>
      )}

      {slotsChecked && !slotsError && (
        <div className="space-y-2 rounded-[var(--radius-sm)] border border-line bg-sunken/50 p-3.5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3">
            Available times ({openSlots.length}){bookedCount > 0 ? ` · ${bookedCount} booked` : ""}
          </p>
          {allSlots.length === 0 ? (
            <p className="text-xs text-ink-3">
              No slots published on {date}. Try another weekday or clinician.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {allSlots.map((slot) => {
                const value = `${slot.start}|${slot.end}`;
                if (slot.taken) {
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled
                      data-slot-status="booked"
                      aria-label={`${slot.start_local}–${slot.end_local} Booked`}
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-sunken px-3 py-1.5 font-mono text-xs tabular-nums text-ink-4 opacity-75"
                    >
                      <span className="line-through">{slot.start_local}–{slot.end_local}</span>
                      <span className="text-[10px] font-semibold uppercase text-warn">Booked</span>
                    </button>
                  );
                }
                const active = selectedSlot === value;
                return (
                  <button
                    key={value}
                    type="button"
                    data-slot-status="available"
                    aria-pressed={active}
                    onClick={() => {
                      if (timeConflict) setSlots(booking.alternatives);
                      if (selectedSlot !== value || timeConflict) {
                        setSelectedSlot(value);
                        setBookingRequestId(crypto.randomUUID());
                      }
                    }}
                    className={`rounded-[var(--radius-sm)] border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? "border-transparent bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                        : "border-line-strong bg-raised text-ink hover:bg-hover"
                    }`}
                  >
                    {slot.start_local}–{slot.end_local}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {chosen && (
        <div
          role="status"
          className="space-y-1 rounded-[var(--radius-sm)] border border-line bg-sunken p-4 text-sm"
        >
          <p className="font-semibold text-ink">{moveAppointmentId ? "Review the replacement time" : "Review your appointment"}</p>
          <p>
            {subject?.label ?? (subject?.is_self ? "You" : "Dependent")} ·{" "}
            {currentProvider?.label}
          </p>
          <p>
            {orgOptions.find((org) => org.id === organizationId)?.name} · {date}{" "}
            · {chosen.start_local}–{chosen.end_local} (clinic time)
          </p>
        </div>
      )}
      <input type="hidden" name="slotWindow" value={selectedSlot} />
      <input type="hidden" name="requestId" value={bookingRequestId} />
      {moveAppointmentId && <input type="hidden" name="moveAppointmentId" value={moveAppointmentId} />}

      {!moveAppointmentId && <div>
        <label
          htmlFor="bookingDesc"
          className="mb-1.5 block text-xs font-medium text-ink-2"
        >
          Reason for visit (optional)
        </label>
        <input
          id="bookingDesc"
          name="description"
          type="text"
          maxLength={120}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (selectedSlot && !timeConflict) setBookingRequestId(crypto.randomUUID());
          }}
          placeholder="e.g. Follow-up blood pressure review"
          className={INPUT_CLASS}
        />
      </div>}

      <div className="flex justify-end border-t border-line pt-4">
        <SubmitButton
          disabled={!chosen || !bookingRequestId || Boolean(timeConflict)}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover disabled:opacity-50"
        >
          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{moveAppointmentId ? "Confirm new time" : "Confirm appointment"}</span>
        </SubmitButton>
      </div>
      </fieldset>
    </form>
  );
}
