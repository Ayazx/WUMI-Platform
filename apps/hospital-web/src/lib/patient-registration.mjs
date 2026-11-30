// Reception-facing patient registration contracts, shared where the stack allows.
// The DB RPC (api_register_patient) is the authoritative backend; this file only defines
// deterministic input normalization and a structured validation result for the web UI.

export const CNIC_FORMATS = [/^\d{13}$/, /^\d{5}-\d{7}-\d$/];

export function normalizeCnic(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length === 13 ? digits : null;
}

export function normalizePhone(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+92") || digits.startsWith("0092") || (digits.startsWith("92") && digits.length === 12)) {
    const rest = trimmed.startsWith("+92")
      ? digits.slice(2)
      : digits.startsWith("0092")
        ? digits.slice(4)
        : digits.slice(2);
    return /^3\d{9}$/.test(rest) ? `0${rest}` : null;
  }
  if (/^03\d{9}$/.test(digits)) return digits;
  return null;
}

export function normalizeName(s) {
  return String(s ?? "").trim().replace(/\s+/g, " ");
}

export function validateRegistration(fields) {
  const errs = [];
  const { givenName, familyName, cnic, birthDate, gender, phone } = fields;
  if (!normalizeName(givenName)) errs.push("given_name: required");
  if (!normalizeName(familyName)) errs.push("family_name: required");
  if (!normalizeCnic(cnic)) errs.push("cnic: required and must be a valid 13-digit CNIC (e.g. 33200-1234567-8)");
  if (!birthDate) errs.push("birth_date: required");
  if (!["male", "female", "other"].includes(gender)) errs.push("gender: required");
  if (!normalizePhone(phone)) errs.push("phone: required and must be a valid Pakistani mobile number (e.g. 03001234567 or +923001234567)");
  return { ok: errs.length === 0, errors: errs };
}
