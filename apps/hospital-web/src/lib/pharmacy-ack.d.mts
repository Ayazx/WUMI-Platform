export const REASON_CODES: Readonly<{ unresolved: string[]; other: string[] }>;
export function reasonOptions(kind: string | null | undefined): readonly string[];
export function contraindicatedFindings(findings: unknown): Array<{ finding_id: string; tier: string; kind: string }>;
export function gatingFindings(findings: unknown): Array<{ finding_id: string; tier: string; kind: string }>;
export function buildAcknowledgements(formEntries: Iterable<[string, unknown]>, findings: unknown): {
  ack: Array<{ finding_id: string; coded_reason: string }>; errors: string[];
};
