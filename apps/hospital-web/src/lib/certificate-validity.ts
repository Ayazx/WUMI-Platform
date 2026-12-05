const clinicCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function certificateToday(now = new Date()): string {
  return clinicCalendar.format(now);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function certificatePeriod(start: string, end: string | null, today: string) {
  if (!isCalendarDate(start) || !isCalendarDate(today)) return "unconfirmed";
  if (end !== null && (!isCalendarDate(end) || end < start)) return "unconfirmed";
  if (today < start) return "upcoming";
  if (end !== null && end < today) return "expired";
  return "current";
}

type Verification = { found: false } | {
  found: true;
  status: "issued" | "revoked" | null;
  valid: boolean;
  valid_from: string;
  valid_until: string | null;
  is_expired: boolean;
};

/** The registry's valid flag attests to issue and expiry. The start date determines when use begins. */
export function certificateVerificationOutcome(result: Verification, today: string) {
  if (!result.found) return "not_found";
  if (result.status === "revoked") return "revoked";
  if (result.status !== "issued") return "unconfirmed";
  if (result.is_expired) return "expired";
  const period = certificatePeriod(result.valid_from, result.valid_until, today);
  if (period === "expired") return "expired";
  if (!result.valid) return "unconfirmed";
  return period === "current" ? "verified" : period;
}
