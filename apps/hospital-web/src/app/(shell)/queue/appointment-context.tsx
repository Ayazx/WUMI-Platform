import { SubmitButton } from "@/components/ui/submit-button";
import { arriveAppointment } from "./actions";

type AppointmentContext = {
  appointmentId: string;
  patientId: string;
  facilityId: string;
  date?: string | null;
};

export function AppointmentContextFields({ appointmentId, patientId, facilityId, date }: AppointmentContext) {
  return (
    <>
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="facilityId" value={facilityId} />
      {date && <input type="hidden" name="date" value={date} />}
    </>
  );
}

export function ReceptionCheckIn({
  context,
  back = "/queue",
}: {
  context: AppointmentContext;
  back?: "/queue" | "/reception";
}) {
  return (
    <details>
      <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-2">
        Verify and check in
      </summary>
      <form action={arriveAppointment} className="my-2 max-w-64 space-y-2 rounded-[var(--radius-sm)] border border-line bg-surface p-2 text-xs">
        <AppointmentContextFields {...context} />
        <input type="hidden" name="back" value={back} />
        <label className="flex items-start gap-2 whitespace-normal text-ink-2">
          <input type="checkbox" name="identityConfirmed" value="1" required className="mt-0.5 accent-accent" />
          <span>I matched two approved patient identifiers to this appointment.</span>
        </label>
        <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
          Check in
        </SubmitButton>
      </form>
    </details>
  );
}
