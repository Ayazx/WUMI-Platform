import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppointmentBookingForm, type BookingSubject } from "@/components/patient/appointment-booking-form";
import { appointmentTime } from "@/components/patient/appointment-time";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { createServerSupabase } from "@/lib/supabase/server";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export default async function PatientAppointmentMovePage({
  params,
}: {
  params: Promise<{ appointmentId: string }>;
}) {
  const { appointmentId } = await params;
  if (!uuid.test(appointmentId)) notFound();
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: appointment, error }, subjectsResponse] = await Promise.all([
    supabase.from("appointments")
      .select("id, patient_id, practitioner_id, organization_id, status, start_time, timezone")
      .eq("id", appointmentId)
      .maybeSingle(),
    supabase.rpc("api_list_booking_subjects"),
  ]);

  const subjects = !subjectsResponse.error && Array.isArray(subjectsResponse.data)
    ? subjectsResponse.data as BookingSubject[] : [];
  const subject = subjects.find((record) => record.patient_id === appointment?.patient_id);
  if (error || !appointment || !subject || !appointment.practitioner_id || !appointment.organization_id) notFound();

  const labelsResponse = await supabase.rpc("api_get_appointment_labels", { p_appointment_ids: [appointmentId] });
  const label = labelsResponse.data?.[appointmentId] as {
    practitioner_label?: string;
    facility_label?: string;
    facility_type?: string;
  } | undefined;
  const currentTime = appointmentTime(appointment.start_time, appointment.timezone);
  const canMove = label?.facility_type !== "dental" &&
    (appointment.status === "booked" || appointment.status === "pending") &&
    appointment.start_time && Date.parse(appointment.start_time) > new Date().getTime();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Change appointment time"
        subtitle="Your original time stays booked unless the new time is confirmed."
        actions={<Link href="/patient/appointments" className="font-semibold text-accent-ink hover:underline">Back to appointments</Link>}
      />
      {!canMove ? (
        <Banner tone="warn">This appointment cannot be moved here. Contact the facility to review your options.</Banner>
      ) : (
        <SectionCard title="Choose a replacement time" description={currentTime ? `Current time: ${currentTime.date} · ${currentTime.time}.` : "Select an available time at the same facility."}>
          <AppointmentBookingForm
            subjects={[subject]}
            providers={[{
              practitioner_id: appointment.practitioner_id,
              label: label?.practitioner_label ?? "Assigned clinician",
              specialties: [],
              organizations: [{ id: appointment.organization_id, name: label?.facility_label ?? "Current facility" }],
            }]}
            moveAppointmentId={appointment.id}
          />
        </SectionCard>
      )}
    </div>
  );
}
