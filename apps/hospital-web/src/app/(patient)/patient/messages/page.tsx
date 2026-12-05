import Link from "next/link";
import { Building2, MessageSquare } from "lucide-react";
import {
  CareMessagesThread,
  type CareMessageRecord,
} from "@/components/care-messages-thread";
import { MotionEnter } from "@/components/motion/motion-enter";
import { readCachedPatientContext } from "@/components/patient/patient-data";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { createServerSupabase } from "@/lib/supabase/server";
import { markPatientMessagesRead, sendPatientCareMessage } from "./actions";

export const instant = false;

type FacilityChoice = {
  id: string;
  name: string;
};

type GranteeFacilityRow = {
  grantee_type?: string | null;
  id?: string | null;
  label?: string | null;
};

export default async function PatientMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ facility?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let clinicListUnavailable = false;
  let threadUnavailable = false;
  let facilities: FacilityChoice[] = [];
  let activeFacility: FacilityChoice | null = null;
  let threadMessages: CareMessageRecord[] = [];

  if (patient) {
    const [allMessagesRes, encountersRes, consentsRes, granteesRes] =
      await Promise.all([
        supabase
          .rpc("api_list_care_messages", {
            p_patient_id: null,
            p_facility_id: null,
            p_limit: 100,
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
        supabase
          .from("encounters")
          .select("organization_id")
          .eq("patient_id", patient.id)
          .neq("status", "entered-in-error")
          .order("updated_at", { ascending: false })
          .limit(50)
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
        supabase
          .from("consents")
          .select("grantee_facility_id")
          .eq("patient_id", patient.id)
          .eq("status", "active")
          .is("revoked_at", null)
          .not("grantee_facility_id", "is", null)
          .limit(50)
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
        supabase
          .rpc("api_search_consent_grantees", {
            p_query: "",
            p_grantee_type: "facility",
          })
          .then(
            (res) => (res.error ? { data: null } : res),
            () => ({ data: null }),
          ),
      ]);

    clinicListUnavailable = [allMessagesRes, encountersRes, consentsRes].some(
      (result) => !Array.isArray(result.data),
    );
    const allMessages: CareMessageRecord[] = Array.isArray(allMessagesRes.data)
      ? (allMessagesRes.data as CareMessageRecord[])
      : [];

    const nameById = new Map<string, string>();
    if (Array.isArray(granteesRes.data)) {
      for (const row of granteesRes.data as GranteeFacilityRow[]) {
        if (row.grantee_type === "facility" && row.id && row.label) {
          nameById.set(row.id, row.label);
        }
      }
    }
    for (const msg of allMessages) {
      if (msg.facility_id && msg.facility_name) {
        nameById.set(msg.facility_id, msg.facility_name);
      }
    }

    const seen = new Set<string>();
    const ordered: FacilityChoice[] = [];
    const addFacility = (
      id: string | null | undefined,
      fallbackName?: string | null,
    ) => {
      const cleanId = (id ?? "").trim();
      if (!cleanId || seen.has(cleanId)) return;
      seen.add(cleanId);
      ordered.push({
        id: cleanId,
        name: nameById.get(cleanId) ?? fallbackName?.trim() ?? "Care clinic",
      });
    };

    // Prioritize clinics with the newest messages so active conversations open first.
    for (let i = allMessages.length - 1; i >= 0; i -= 1) {
      const msg = allMessages[i];
      addFacility(msg.facility_id, msg.facility_name);
    }

    if (Array.isArray(encountersRes.data)) {
      for (const enc of encountersRes.data as {
        organization_id?: string | null;
      }[]) {
        addFacility(enc.organization_id);
      }
    }

    if (Array.isArray(consentsRes.data)) {
      for (const consent of consentsRes.data as {
        grantee_facility_id?: string | null;
      }[]) {
        addFacility(consent.grantee_facility_id);
      }
    }

    facilities = ordered;
    const requestedId = (sp.facility ?? "").trim();
    activeFacility = requestedId
      ? (facilities.find((f) => f.id === requestedId) ?? null)
      : (facilities[0] ?? null);

    if (activeFacility) {
      const scopedRes = await supabase
        .rpc("api_list_care_messages", {
          p_patient_id: null,
          p_facility_id: activeFacility.id,
          p_limit: 100,
        })
        .then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        );

      threadUnavailable = !Array.isArray(scopedRes.data);
      threadMessages = Array.isArray(scopedRes.data)
        ? (scopedRes.data as CareMessageRecord[])
        : allMessages.filter((m) => m.facility_id === activeFacility!.id);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Care team messages"
        subtitle="Choose a clinic to read or send a message."
      />

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record before messaging your care team."
            actionHref="/patient/profile"
            actionLabel="Link my clinic record"
          />
        </SectionCard>
      ) : !activeFacility && (clinicListUnavailable || sp.facility) ? (
        <Banner tone="warn">
          This clinic could not be opened.{" "}
          <Link href="/patient/messages" className="underline">
            Return to my care teams
          </Link>
        </Banner>
      ) : !activeFacility ? (
        <SectionCard>
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="No linked clinics yet"
            description="Once you visit a Wumi clinic or grant consent, you can message your care team directly here."
            actionHref="/patient/consents"
            actionLabel="Manage consents"
          />
        </SectionCard>
      ) : (
        <div className="space-y-4">
          {clinicListUnavailable && (
            <Banner tone="warn">
              Some of your clinics could not be loaded.
            </Banner>
          )}
          {facilities.length > 1 && (
            <nav
              aria-label="Care team clinics"
              className="flex flex-wrap items-center gap-2"
            >
              {facilities.map((facility) => {
                const isSelected = facility.id === activeFacility.id;
                return (
                  <Link
                    key={facility.id}
                    href={`/patient/messages?facility=${encodeURIComponent(facility.id)}`}
                    aria-current={isSelected ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? "border-accent-ink/40 bg-accent-surface text-accent-ink"
                        : "border-line-strong bg-raised text-ink-2 hover:bg-hover hover:text-ink"
                    }`}
                  >
                    <Building2
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{facility.name}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <h2 className="text-lg font-semibold text-ink">
            Messages with {activeFacility.name}
          </h2>
          {threadUnavailable && (
            <Banner tone="warn">
              This conversation could not be refreshed. Recent messages may be
              missing.
            </Banner>
          )}
          <MotionEnter>
            <CareMessagesThread
              key={activeFacility.id}
              messages={threadMessages}
              viewerKind="patient"
              facilityName={activeFacility.name}
              sendMessageAction={sendPatientCareMessage.bind(
                null,
                activeFacility.id,
              )}
              markReadAction={markPatientMessagesRead.bind(
                null,
                activeFacility.id,
              )}
            />
          </MotionEnter>
        </div>
      )}
    </div>
  );
}
