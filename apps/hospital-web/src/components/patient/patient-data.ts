import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";

export type PatientIdentifier = {
  type: string;
  system: string | null;
  value: string | null;
};

export type EmergencyContact = {
  name: string;
  phone: string;
};

export type PatientSelfProfile = {
  id: string;
  app_id: string | null;
  card_token: string | null;
  given_name: string | null;
  family_name: string | null;
  gender: string | null;
  birth_date: string | null;
  phone: string | null;
  record_sharing_posture: "private" | "open" | null;
  emergency_contact: EmergencyContact | null;
  identifiers: PatientIdentifier[];
  updated_at: string | null;
  base_version: number;
};

export type PatientContextResult = {
  userId: string;
  email: string | null;
  patient: PatientSelfProfile | null;
  error: string | null;
};

function extractEmergencyContact(ext: unknown): EmergencyContact | null {
  if (!ext || typeof ext !== "object") return null;
  const ec = (ext as Record<string, unknown>).emergency_contact;
  if (!ec || typeof ec !== "object") return null;
  const rec = ec as Record<string, unknown>;
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  const phone = typeof rec.phone === "string" ? rec.phone.trim() : "";
  if (!name && !phone) return null;
  return { name, phone };
}

function toBaseVersion(updatedAt: string | null): number {
  if (!updatedAt) return 0;
  const ms = Date.parse(updatedAt);
  if (!Number.isFinite(ms)) return 0;
  // Postgres emits up to six fractional digits, while Date.parse retains only three.
  const fraction = updatedAt.match(/\.(\d+)(?:Z|[+-]\d{2}(?::?\d{2})?)?$/i)?.[1] ?? "";
  return ms * 1000 + Number(fraction.padEnd(6, "0").slice(3, 6));
}

export function formatPatientFullName(
  patient: Pick<PatientSelfProfile, "given_name" | "family_name"> | null,
  fallbackEmail?: string | null,
): string {
  const parts = [patient?.given_name, patient?.family_name]
    .map((s) => (s ?? "").trim())
    .filter(Boolean);
  if (parts.length > 0) return parts.join(" ");
  if (fallbackEmail) return fallbackEmail.split("@")[0] || "Wumi Patient";
  return "Wumi Patient";
}

/**
 * The database binds each identifier as `wumi1.<32-hex row tag>.<value>` before encrypting it, and
 * authz.decrypt_phi strips that envelope. A database where it does not must still never show it.
 */
function unwrapIdentifier(raw: string): string {
  return raw.replace(/^wumi1\.[0-9a-f]{32}\./, "");
}

export function maskCnic(value: string | null | undefined): string {
  if (!value) return "Not linked";
  const raw = unwrapIdentifier(value);
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-•••••••-${digits.slice(12)}`;
  }
  if (raw.length <= 4) return "••••";
  return `${raw.slice(0, 2)}••••${raw.slice(-2)}`;
}

export function formatCnic(value: string | null | undefined): string {
  if (!value) return "Not linked";
  const raw = unwrapIdentifier(value);
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
  }
  return raw;
}

// shortcut: one clinic time zone (Pakistan); pass the facility's zone once clinics open elsewhere.
const CLINIC_TIME = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.trim().replace("T", " ");
  if (!/^\d{4}-\d{2}-\d{2}/.test(normalized)) return normalized;
  // The database sends instants in UTC; show the clinic's wall time, not UTC.
  if (/\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/.test(normalized)) {
    const instant = new Date(value.trim());
    if (!Number.isNaN(instant.getTime())) {
      const p = Object.fromEntries(CLINIC_TIME.formatToParts(instant).map((part) => [part.type, part.value]));
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
    }
  }
  return normalized.length >= 16 ? normalized.slice(0, 16) : normalized;
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatChartLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 10);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export async function loadPatientProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ patient: PatientSelfProfile | null; error: string | null }> {
  const [recordRes, rowRes] = await Promise.all([
    supabase.rpc("api_get_my_record"),
    supabase
      .from("patients")
      .select(
        "id, app_id, card_token, given_name, family_name, gender, birth_date, phone, record_sharing_posture, fhir_extensions, updated_at",
      )
      .eq("user_id", userId)
      .is("merged_into", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  const row = (rowRes.data ?? null) as {
    id: string;
    app_id: string | null;
    card_token: string | null;
    given_name: string | null;
    family_name: string | null;
    gender: string | null;
    birth_date: string | null;
    phone: string | null;
    record_sharing_posture: string | null;
    fhir_extensions: unknown;
    updated_at: string | null;
  } | null;

  const rec = (recordRes.data ?? null) as {
    id?: string;
    app_id?: string | null;
    given_name?: string | null;
    family_name?: string | null;
    gender?: string | null;
    birth_date?: string | null;
    phone?: string | null;
    identifiers?: PatientIdentifier[];
  } | null;

  if (!row && !rec?.id) {
    const err =
      recordRes.error && recordRes.error.message !== "no_patient_record"
        ? recordRes.error.message
        : rowRes.error?.message ?? null;
    return { patient: null, error: err };
  }

  const postureRaw = row?.record_sharing_posture;
  const posture = postureRaw === "open" || postureRaw === "private" ? postureRaw : null;

  return {
    patient: {
      id: rec?.id ?? row!.id,
      app_id: rec?.app_id ?? row?.app_id ?? null,
      card_token: row?.card_token ?? null,
      given_name: rec?.given_name ?? row?.given_name ?? null,
      family_name: rec?.family_name ?? row?.family_name ?? null,
      gender: rec?.gender ?? row?.gender ?? null,
      birth_date: rec?.birth_date ?? row?.birth_date ?? null,
      phone: rec?.phone ?? row?.phone ?? null,
      record_sharing_posture: posture,
      emergency_contact: extractEmergencyContact(row?.fhir_extensions),
      identifiers: Array.isArray(rec?.identifiers) ? rec!.identifiers : [],
      updated_at: row?.updated_at ?? null,
      base_version: toBaseVersion(row?.updated_at ?? null),
    },
    error: null,
  };
}

/** The patient shell and page share this read within one authenticated render. */
export const readCachedMyConsents = cache(async () => {
  const supabase = await createServerSupabase();
  return await supabase.rpc("api_list_my_consents");
});

export const readCachedPatientContext = cache(
  async (): Promise<PatientContextResult | null> => {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { patient, error } = await loadPatientProfile(supabase, user.id);
    return {
      userId: user.id,
      email: user.email ?? null,
      patient,
      error,
    };
  },
);
