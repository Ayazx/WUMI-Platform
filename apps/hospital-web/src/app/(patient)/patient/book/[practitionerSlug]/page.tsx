import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Calendar } from "lucide-react";
import { AppointmentBookingForm, type BookingSubject } from "@/components/patient/appointment-booking-form";
import { readCachedPatientContext } from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import type { PractitionerProfile } from "@/lib/public-directory.mjs";
import { listingPath, SLUG } from "@/lib/public-directory.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

/** Hand-off from a public profile: the signed-in patient books with the existing booking form. */
export default async function BookFromDirectoryPage({ params, searchParams }: PageProps<"/patient/book/[practitionerSlug]">) {
  const { practitionerSlug } = await params;
  if (!SLUG.test(practitionerSlug)) notFound();
  const sp = await searchParams;
  const wanted = typeof sp.facility === "string" ? sp.facility : null;

  const ctx = await readCachedPatientContext();
  if (!ctx) redirect("/login");
  const supabase = await createServerSupabase();
  const [profileRes, subjectsRes] = await Promise.all([
    supabase.rpc("api_public_get_practitioner", { p_slug: practitionerSlug }),
    ctx.patient ? supabase.rpc("api_list_booking_subjects") : Promise.resolve({ data: null, error: null }),
  ]);
  if (profileRes.error?.message === "listing_not_found") notFound();
  const p = profileRes.data as PractitionerProfile | null;
  const name = p ? [p.title, p.display_name].filter(Boolean).join(" ") : "this doctor";
  const back = p ? listingPath(p.kind, p.slug) ?? "/find-care" : "/find-care";

  // The chosen facility goes first; ?facility= is a facility slug or id. If it is lost through sign-in, the first one is used.
  const facilities = p?.booking.facilities ?? [];
  const chosen = facilities.find((f) => f.slug === wanted || f.id === wanted);
  const ordered = chosen ? [chosen, ...facilities.filter((f) => f !== chosen)] : facilities;
  const subjects: BookingSubject[] = Array.isArray(subjectsRes.data) && !subjectsRes.error
    ? (subjectsRes.data as BookingSubject[])
    : ctx.patient
      ? [{ patient_id: ctx.patient.id, label: [ctx.patient.given_name, ctx.patient.family_name].filter(Boolean).join(" "), relationship: null, is_self: true }]
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Book with ${name}`}
        subtitle="Pick who the visit is for, the place and a time. Times are Pakistan time."
        actions={<Link href={back} className="inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">Back to profile</Link>}
      />
      {profileRes.error ? (
        <Banner tone="warn">{refusal(profileRes.error.message)}</Banner>
      ) : !ctx.patient ? (
        <SectionCard>
          <EmptyState
            icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
            title="Set up your patient profile first"
            description="It takes a few minutes. Then come back here to pick a time."
            actionHref="/patient/welcome"
            actionLabel="Set up my profile"
          />
        </SectionCard>
      ) : !p || ordered.length === 0 ? (
        <Banner tone="warn">Online booking is not open yet for {name}.</Banner>
      ) : (
        <SectionCard title="Choose a time" description={`At ${ordered[0].name}${ordered[0].city ? `, ${ordered[0].city}` : ""}. You can pick another place in the form.`}>
          <AppointmentBookingForm
            subjects={subjects}
            providers={[{
              practitioner_id: p.booking.practitioner_id,
              label: name,
              specialties: p.specialties.map((s) => s.display),
              organizations: ordered.map((f) => ({ id: f.id, name: [f.name, f.city].filter(Boolean).join(", ") })),
            }]}
          />
        </SectionCard>
      )}
    </div>
  );
}
