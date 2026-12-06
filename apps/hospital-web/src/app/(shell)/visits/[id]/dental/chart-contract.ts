export const FINDINGS = {
  sound: "Sound",
  caries: "Caries",
  restored: "Restored",
  missing: "Missing",
  impacted: "Impacted",
  fractured: "Fractured",
  implant: "Implant",
  prosthesis: "Prosthesis",
} as const;

export const SURFACES = {
  whole: "Whole tooth",
  occlusal: "Occlusal",
  incisal: "Incisal",
  mesial: "Mesial",
  distal: "Distal",
  buccal: "Buccal",
  labial: "Labial",
  lingual: "Lingual",
  palatal: "Palatal",
} as const;

export const CORRECTION_REASONS = {
  entry_error: "Entry error",
  site_error: "Incorrect site",
  measurement_error: "Measurement error",
  entered_in_error: "Void an entry made in error",
} as const;

export const PERIODONTAL_SITES = ["MB", "B/F", "DB", "ML/P", "L/P", "DL/P"] as const;
export const PERIODONTAL_SITE_LABELS = ["Mesiobuccal", "Buccal or facial", "Distobuccal", "Mesiolingual or mesiopalatal", "Lingual or palatal", "Distolingual or distopalatal"] as const;
export const MAX_DEPTH_MM = 20;

export type Finding = keyof typeof FINDINGS;
export type Surface = keyof typeof SURFACES;
export type CorrectionReason = keyof typeof CORRECTION_REASONS;

type ChartVersion = {
  id: string;
  tooth: string;
  encounter_id: string;
  supersedes_id: string | null;
  reason_code: CorrectionReason | null;
  observed_at: string;
  recorded_at: string;
  recorded_by: string;
  recorded_by_name?: string | null;
  current: boolean;
};

export type FindingVersion = ChartVersion & { surface: Surface; finding: Finding };
export type PeriodontalVersion = ChartVersion & { depths: number[] };
export type DentalChartData = { ok: true; findings: FindingVersion[]; periodontal: PeriodontalVersion[] };
export type ChartActionState = { kind: "idle" | "saved" | "failed"; message: string };

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && uuidPattern.test(value);

export const isFdiTooth = (value: unknown): value is string =>
  typeof value === "string" && /^(?:[1-4][1-8]|[5-8][1-5])$/.test(value);

export function chartError(reason: unknown) {
  switch (reason) {
    case "chart_entry_conflict":
    case "request_conflict":
    case "entry_voided":
      return "The chart has changed. Reload before recording a correction.";
    case "invalid_arguments":
      return "Check the measurement values, tooth, surface and correction details.";
    case "encounter_not_editable":
      return "This visit is no longer open for charting.";
    case "dental_not_enabled":
      return "Dental charting is not enabled for this facility.";
    case "facility_frozen":
    case "facility_writes_frozen":
      return "The facility has paused writes. Contact the facility administrator.";
    case "rate_limited":
      return "The workstation has reached its request limit. Wait and try again.";
    case "not_authorized":
    case "consent_required":
    case "facility_not_available":
      return "You do not have authority to chart in this visit. Check your facility and patient access.";
    default:
      return "Wumi could not confirm this entry. Check the chart before trying again.";
  }
}
