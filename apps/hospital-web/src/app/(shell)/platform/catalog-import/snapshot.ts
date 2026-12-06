/**
 * Verified medication catalog snapshot: parsing, integrity digest and structural checks.
 * Runs in the browser (instant feedback) and in the server action (the authoritative
 * pre-check before the database dry run). The database re-validates every row, including
 * formulary mapping and ingredient resolution, which only it can see.
 *
 * Nothing here knows any real product. Registrations come only from an operator's file.
 */

export const SNAPSHOT_FORMAT = "wumi.medication_catalog_snapshot.v1";
/** Under Next's default 1 MB server-action body limit, with room for the other fields. */
export const MAX_SNAPSHOT_BYTES = 900_000;
export const MAX_PRODUCTS = 20_000;

/** Countries an operator can install, each with the only authority accepted for it. */
export const COUNTRY_AUTHORITIES: Readonly<Record<string, string>> = { PK: "DRAP", US: "FDA" };

export const PRODUCT_FIELDS = [
  "registration_id",
  "generic_name",
  "brand_name",
  "manufacturer",
  "strength",
  "dosage_form",
  "route",
  "release_characteristic",
  "formulary_code",
] as const;
type ProductField = (typeof PRODUCT_FIELDS)[number];
const OPTIONAL: ReadonlySet<string> = new Set(["brand_name", "release_characteristic"]);
const MAX_LENGTH = (field: string) =>
  field === "dosage_form" || field === "route" || field === "release_characteristic" ? 100 : 150;

export type CatalogProduct = Record<ProductField, string | null>;
export type CatalogSnapshot = {
  format: string;
  country_code: string;
  authority: string;
  source_url: string;
  source_version: string;
  valid_until: string;
  synthetic?: boolean;
  products: unknown[];
};
/** row 0 is the envelope; product rows count from 1, like the database. */
export type RowError = { row: number; field: string; code: string };
export type SnapshotMeta = {
  countryCode: string;
  sourceUrl?: string;
  sourceVersion?: string;
  validUntil?: string;
};

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const normalizeDigest = (value: string) => value.trim().toLowerCase();
export const isDigest = (value: string) => /^[0-9a-f]{64}$/.test(normalizeDigest(value));

/** RFC 4180: quoted fields, doubled quotes, CRLF or LF, embedded newlines and commas. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (quoted) throw new Error("csv_unterminated_quote");
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * Builds the canonical snapshot from the operator's text. JSON carries its own envelope;
 * CSV carries product rows and takes the envelope from the form.
 */
export function parseSnapshot(
  text: string,
  format: "json" | "csv",
  meta: SnapshotMeta,
): { snapshot: CatalogSnapshot | null; errors: RowError[] } {
  if (new TextEncoder().encode(text).length > MAX_SNAPSHOT_BYTES) {
    return { snapshot: null, errors: [{ row: 0, field: "snapshot", code: "snapshot_too_large" }] };
  }
  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { snapshot: null, errors: [{ row: 0, field: "snapshot", code: "invalid_json" }] };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { snapshot: null, errors: [{ row: 0, field: "snapshot", code: "snapshot_not_object" }] };
    }
    const snapshot = parsed as CatalogSnapshot;
    return { snapshot, errors: validateSnapshot(snapshot, meta.countryCode) };
  }

  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch {
    return { snapshot: null, errors: [{ row: 0, field: "snapshot", code: "invalid_csv" }] };
  }
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = PRODUCT_FIELDS.filter((f) => !OPTIONAL.has(f) && !header.includes(f));
  if (rows.length === 0 || missing.length > 0) {
    return {
      snapshot: null,
      errors: (missing.length ? missing : ["header"]).map((field) => ({ row: 0, field, code: "missing_column" })),
    };
  }
  const products = rows.slice(1).map((cells) => {
    const product: Record<string, string | null> = {};
    for (const field of PRODUCT_FIELDS) {
      const at = header.indexOf(field);
      const value = at >= 0 ? (cells[at] ?? "").trim() : "";
      product[field] = value === "" ? null : value;
    }
    return product;
  });
  const snapshot: CatalogSnapshot = {
    format: SNAPSHOT_FORMAT,
    country_code: meta.countryCode,
    authority: COUNTRY_AUTHORITIES[meta.countryCode] ?? "",
    source_url: (meta.sourceUrl ?? "").trim(),
    source_version: (meta.sourceVersion ?? "").trim(),
    valid_until: (meta.validUntil ?? "").trim(),
    products,
  };
  return { snapshot, errors: validateSnapshot(snapshot, meta.countryCode) };
}

/** The structural half of the database's checks, so an operator sees row errors at once. */
export function validateSnapshot(snapshot: CatalogSnapshot, countryCode: string, now = new Date()): RowError[] {
  const errors: RowError[] = [];
  const envelope = (field: string, code: string) => errors.push({ row: 0, field, code });
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  if (snapshot.format !== SNAPSHOT_FORMAT) envelope("format", "unsupported_format");
  if (!/^[A-Z]{2}$/.test(snapshot.country_code ?? "") || snapshot.country_code !== countryCode) {
    envelope("country_code", "country_mismatch");
  }
  const expected = COUNTRY_AUTHORITIES[countryCode];
  if (!expected || text(snapshot.authority) !== expected) envelope("authority", "authority_mismatch");
  if (!/^https:\/\/[^/\s]+/.test(text(snapshot.source_url)) || text(snapshot.source_url).length > 2048) {
    envelope("source_url", "invalid_source_url");
  }
  const version = text(snapshot.source_version);
  if (version.length < 1 || version.length > 150) envelope("source_version", "invalid_source_version");
  const validUntil = new Date(text(snapshot.valid_until));
  if (!text(snapshot.valid_until) || Number.isNaN(validUntil.getTime())) envelope("valid_until", "invalid_valid_until");
  else if (validUntil <= now) envelope("valid_until", "snapshot_expired");

  if (!Array.isArray(snapshot.products) || snapshot.products.length === 0) {
    envelope("products", "products_required");
    return errors;
  }
  if (snapshot.products.length > MAX_PRODUCTS) {
    envelope("products", "too_many_products");
    return errors;
  }

  const seen = new Set<string>();
  snapshot.products.forEach((raw, index) => {
    const row = index + 1;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push({ row, field: "row", code: "row_not_object" });
      return;
    }
    const product = raw as Record<string, unknown>;
    let ok = true;
    for (const field of PRODUCT_FIELDS) {
      const value = product[field];
      if (value !== undefined && value !== null && typeof value !== "string") {
        errors.push({ row, field, code: "not_text" });
        ok = false;
        continue;
      }
      const trimmed = text(value);
      if (trimmed === "" && !OPTIONAL.has(field)) {
        errors.push({ row, field, code: "required" });
        ok = false;
      } else if (trimmed.length > MAX_LENGTH(field)) {
        errors.push({ row, field, code: "too_long" });
        ok = false;
      }
    }
    if (!ok) return;
    const registration = text(product.registration_id).toLowerCase();
    if (seen.has(registration)) errors.push({ row, field: "registration_id", code: "duplicate_registration_id" });
    seen.add(registration);
  });
  return errors;
}
