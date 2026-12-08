import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { setDentalWhatsAppPreference } from "./actions";

export const instant = false;

type Preference = {
  organization_id: string;
  patient_id: string;
  name: string;
  phone_verified: boolean;
  opted_in: boolean;
  available: boolean;
};

export default async function DentalWhatsAppPreferences({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_my_dental_whatsapp_preferences");
  const preferences: Preference[] = Array.isArray(data) ? data : [];
  return (
    <div className="space-y-5">
      <PageHeader title="WhatsApp appointment reminders" backHref="/patient/appointments" backLabel="Appointments" />
      {result === "saved" && <Banner tone="success">Reminder preference saved.</Banner>}
      {result === "error" && <Banner tone="warn">The preference could not be saved. Check your verified phone and try again.</Banner>}
      {error ? <EmptyState title="Preferences unavailable" description="Try again later or ask the dental practice for help." /> :
        preferences.length === 0 ? <EmptyState title="No WhatsApp reminders available" description="None of the dental practices you have booked with send reminders through WhatsApp yet." /> :
          preferences.map(preference => (
            <SectionCard key={`${preference.organization_id}-${preference.patient_id}`} title={preference.name}>
              <p className="text-sm text-ink-2">Allow this practice to send appointment reminders through WhatsApp to your verified account phone. You can turn them off here or reply STOP.</p>
              {preference.opted_in || preference.available && preference.phone_verified ? (
                <form action={setDentalWhatsAppPreference} className="mt-3">
                  <input type="hidden" name="organization" value={preference.organization_id} />
                  <input type="hidden" name="patient" value={preference.patient_id} />
                  <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg" name="choice" value={preference.opted_in ? "opt-out" : "opt-in"}>
                    {preference.opted_in ? "Turn off WhatsApp reminders" : "Allow WhatsApp reminders"}
                  </SubmitButton>
                </form>
              ) : <p className="mt-3 text-sm font-medium text-ink">{preference.available ? 'Verify your account phone to enable reminders.' : 'WhatsApp reminders are paused at this practice.'}</p>}
            </SectionCard>
          ))}
    </div>
  );
}
