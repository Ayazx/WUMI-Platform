// shortcut: one clinic time zone (Pakistan); pass the facility's zone once clinics open elsewhere.
const CLINIC_TIME = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** "YYYY-MM-DD HH:mm" in the clinic's wall time. The database sends instants in UTC. */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.trim().replace("T", " ");
  if (!/^\d{4}-\d{2}-\d{2}/.test(normalized)) return normalized;
  if (/\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/.test(normalized)) {
    const instant = new Date(value.trim());
    if (!Number.isNaN(instant.getTime())) {
      const p = Object.fromEntries(CLINIC_TIME.formatToParts(instant).map((part) => [part.type, part.value]));
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
    }
  }
  return normalized.length >= 16 ? normalized.slice(0, 16) : normalized;
}

/** The clinic calendar day of an instant; a plain date passes through unchanged. */
export function formatDay(value: string | null | undefined): string {
  return formatTimestamp(value).slice(0, 10);
}

/** Today's date ("YYYY-MM-DD") on the clinic's calendar. */
export function clinicToday(): string {
  return formatDay(new Date().toISOString());
}
