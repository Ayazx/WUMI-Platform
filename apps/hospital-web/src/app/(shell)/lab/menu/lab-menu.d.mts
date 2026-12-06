export const requiresOrderLabels: Record<string, string>;
export const publishLabels: Record<string, string>;
export function rupeesToMinor(value: unknown): number | null | undefined;
export function offeringPayload(fields: Record<string, unknown>):
  | { payload: Record<string, unknown>; error?: undefined }
  | { error: string; payload?: undefined };
export function areasPayload(rows: Record<string, unknown>[]):
  | { areas: { city: string; areas: string[]; fee_minor: number; hours: string | null }[]; error?: undefined }
  | { error: string; areas?: undefined };
export function labViews(selected: "menu" | "bookings"): { href: string; label: string; selected: boolean }[];
