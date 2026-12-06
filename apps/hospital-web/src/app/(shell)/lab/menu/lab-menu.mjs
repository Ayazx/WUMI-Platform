// Pure helpers for the lab test menu desk (wave 13, Track 6). Tested by scripts/lab-booking.test.mjs.

const RUPEES = /^\d{1,7}(\.\d{1,2})?$/;

export const requiresOrderLabels = {
  always: "Always needs a doctor's order",
  lab_policy: "The lab decides at the counter (online booking needs an order)",
  never: "No order needed",
};

/** The lab desk tabs shared by the menu and bookings pages. */
export function labViews(selected) {
  return [
    { href: "/lab", label: "Lab orders", selected: false },
    { href: "/lab/bookings", label: "Patient bookings", selected: selected === "bookings" },
    { href: "/lab/menu", label: "Test menu", selected: selected === "menu" },
    { href: "/lab/catalog", label: "Analyzer policy", selected: false },
  ];
}

export const publishLabels = { draft: "Draft", published: "Published", retired: "Retired" };

/** Rupees as typed ("450" or "450.50") to minor units, null when blank, undefined when invalid. */
export function rupeesToMinor(value) {
  const text = String(value ?? "").trim().replaceAll(",", "");
  if (text === "") return null;
  if (!RUPEES.test(text)) return undefined;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** The offering form to the api_upsert_lab_offering payload, or { error } when a field is invalid. */
export function offeringPayload(fields) {
  const text = (key) => String(fields[key] ?? "").trim();
  const price = rupeesToMinor(fields.price);
  const hours = text("turnaround_hours");
  if (price === undefined || (hours !== "" && !/^\d{1,4}$/.test(hours))) return { error: "invalid_offering_field" };
  const requires = text("requires_order") || "always";
  return {
    payload: {
      ...(text("offering_id") ? { offering_id: text("offering_id") } : { loinc_code: text("loinc_code") }),
      name: text("name"),
      specimen: text("specimen"),
      preparation: text("preparation") || null,
      turnaround_hours: hours === "" ? null : Number(hours),
      price_minor: price,
      currency: "PKR",
      home_collection_available: fields.home_collection === "on",
      requires_order: requires,
      self_order_enabled: requires === "never" && fields.self_order === "on",
      publish_status: text("publish_status") || "draft",
    },
  };
}

/** Rows of the home collection form (city, areas, fee, hours) to the RPC array; blank rows are skipped. */
export function areasPayload(rows) {
  const out = [];
  for (const row of rows) {
    const city = String(row.city ?? "").trim();
    if (!city) continue;
    const fee = rupeesToMinor(row.fee);
    if (fee === undefined) return { error: "invalid_argument" };
    out.push({
      city,
      areas: String(row.areas ?? "").split(",").map((a) => a.trim()).filter(Boolean),
      fee_minor: fee ?? 0,
      hours: String(row.hours ?? "").trim() || null,
    });
  }
  return { areas: out };
}
