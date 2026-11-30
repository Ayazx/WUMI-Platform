export function parseResultField(formEntries: Iterable<[string, unknown]>): Array<{
  system: string; code: string; clientDisplay: string; clientUnit: string; value: string;
}>;
export function authoritativeRange(catalog: unknown, code: string, sex: string | null, fallbackUnit?: string | null): {
  low: number | null; high: number | null; unit: string | null;
} | null;
export function buildObservations(formEntries: Iterable<[string, unknown]>, opts: {
  orderId: string; reportId: string; sex: string | null; catalog?: unknown; displays?: Record<string, string>;
}): { rows: object[]; errors: string[] };
