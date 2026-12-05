export const REASON_CODES: Readonly<{ unresolved: string[]; other: string[] }>;
export function reasonOptions(kind: string | null | undefined): readonly string[];
export function contraindicatedFindings(findings: unknown): Array<{ finding_id: string; tier: string; kind: string }>;
export function gatingFindings(findings: unknown): Array<{ finding_id: string; tier: string; kind: string }>;
export function buildAcknowledgements(formEntries: Iterable<[string, unknown]>, findings: unknown): {
  ack: Array<{ finding_id: string; coded_reason: string }>; errors: string[];
};

export type MedicationFinding = {
  finding_id: string;
  tier: "contraindicated" | "major" | "moderate" | "minor";
  kind: string;
  a: string;
  b?: string | null;
  reason?: string | null;
  action?: string | null;
};
export type MedicationSafety = {
  findings: MedicationFinding[];
  major: MedicationFinding[];
  contraindicated: MedicationFinding[];
  moderate: MedicationFinding[];
  digest: string;
  medicationsAvailable: boolean;
  allergiesAvailable: boolean;
  excludedRecords: number;
};
export function readMedicationSafety(payload: unknown): MedicationSafety | null;

export type DispenseDraft = { balance: number | null; unit: string | null };
export function readDispenseDraft(payload: unknown, requestId: string): DispenseDraft | null;
