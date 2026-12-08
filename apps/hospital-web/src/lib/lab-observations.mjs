// Pure, server-side construction of lab observation RPC rows.
// Clinical safety: reference ranges and display names are AUTHORITATIVE from the database.
// Values supplied by the browser (low/high/display in the field name) are ignored.
export function parseResultField(formEntries) {
  const out = [];
  for (const [key, raw] of formEntries) {
    const isCoded = key.startsWith("c:");
    if (!key.startsWith("v:") && !isCoded) continue;
    const parts = key.split("|");
    const [, system = "", code = "", display = "", unit = ""] = parts;
    const value = String(raw).trim();
    if (value === "") continue;
    out.push({
      kind: isCoded ? "coded" : "quantity",
      system,
      code,
      clientDisplay: decodeSafe(display),
      clientUnit: unit,
      value,
    });
  }
  return out;
}

function decodeSafe(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

const normUnit = (u) => String(u ?? "").trim().toLowerCase();

export function authoritativeRange(catalog, code, sex, clientUnit) {
  const rows = (Array.isArray(catalog) ? catalog : []).filter((r) => r.loinc_code === code);
  if (rows.length === 0) return null;

  const cu = normUnit(clientUnit);
  const unitRows = cu
    ? rows.filter((r) => r.unit == null || normUnit(r.unit) === cu)
    : rows;

  if (cu && unitRows.length === 0) {
    const expected = [...new Set(rows.map((r) => r.unit).filter(Boolean))];
    return { mismatch: true, expectedUnits: expected, low: null, high: null, unit: null };
  }

  const exact = unitRows.find((r) => sex && r.sex === sex);
  const both = unitRows.find((r) => r.sex === "both");
  const found = exact ?? both ?? null;
  if (!found) return null;
  return {
    mismatch: false,
    low: found.normal_low ?? null,
    high: found.normal_high ?? null,
    unit: found.unit ?? (clientUnit || null),
  };
}

/**
 * @returns {{rows: object[], errors: string[]}}
 */
export function buildObservations(formEntries, { orderId, reportId, sex, catalog = [], displays = {} }) {
  const fields = parseResultField(formEntries);
  const rows = [];
  const errors = [];
  for (const f of fields) {
    if (f.kind === "coded") {
      const [answerSystem = "", answerCode = "", answerDisplay = ""] = f.value.split("|");
      if (!answerSystem || !answerCode) {
        errors.push(`Invalid coded value for ${f.code}`);
        continue;
      }
      rows.push({
        p_service_request_id: orderId,
        p_diagnostic_report_id: reportId,
        p_code_system: f.system,
        p_code: f.code,
        p_code_display: displays[f.code] ?? f.clientDisplay ?? null,
        p_value_type: "codeable",
        p_value_codeable_system: answerSystem,
        p_value_codeable_code: answerCode,
        p_value_codeable_display: answerDisplay || null,
      });
      continue;
    }

    // Plain decimals only: Number() would also take "0x10" or "1e3" as a result value.
    const number = /^\s*-?\d+(\.\d+)?\s*$/.test(String(f.value)) ? Number(f.value) : NaN;
    if (!Number.isFinite(number)) {
      errors.push(`Non-numeric value for ${f.code}`);
      continue;
    }
    const range = authoritativeRange(catalog, f.code, sex, f.clientUnit);
    if (range?.mismatch) {
      errors.push(
        `Unit mismatch for ${f.code}: got '${f.clientUnit}', expected ${range.expectedUnits.join(" or ")}`,
      );
      continue;
    }
    const unit = f.clientUnit || range?.unit || null;
    rows.push({
      p_service_request_id: orderId,
      p_diagnostic_report_id: reportId,
      p_code_system: f.system,
      p_code: f.code,
      p_code_display: displays[f.code] ?? f.clientDisplay ?? null,
      p_value_type: "quantity",
      p_value_quantity: number,
      p_unit: unit,
      p_range_low: range?.low ?? null,
      p_range_high: range?.high ?? null,
      p_range_unit: range?.low != null || range?.high != null ? (range?.unit ?? unit) : null,
    });
  }
  return { rows, errors };
}
