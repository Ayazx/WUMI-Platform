export function appointmentTime(value: string | null, timezone?: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  // Every pilot facility is in Pakistan; a missing or bad zone must not shift times by 5 hours.
  let zone = timezone || "Asia/Karachi";
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    zone = "Asia/Karachi";
  }
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone }).format(date);
  return {
    day: part({ day: "2-digit" }),
    month: part({ month: "short" }),
    date: part({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    // "GMT+5" means little to patients; the rest of the portal says "Pakistan time".
    time: zone === "Asia/Karachi"
      ? `${part({ hour: "2-digit", minute: "2-digit" })} Pakistan time`
      : part({ hour: "2-digit", minute: "2-digit", timeZoneName: "short" }),
  };
}
