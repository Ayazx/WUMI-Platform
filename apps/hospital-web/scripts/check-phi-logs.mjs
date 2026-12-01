/**
 * G-31 — no PHI in logs.
 *
 * A log line is the one copy of a patient record that leaves the database with no RLS
 * policy, no audit row and no retention rule. `console.error("save failed", payload)` in a
 * server action writes a name, a CNIC or a clinical note into the platform log, where it
 * sits for as long as the platform keeps logs, readable by anyone with log access, and
 * `raise notice 'patient %', v_patient_id` does the same inside Postgres.
 *
 * This gate is a grep, not a linter: it has no opinions about log levels or formats, it
 * refuses log statements whose text reaches for an identifier-shaped value. Rule and the
 * safe pattern: docs/security/LOG-HYGIENE.md.
 *
 * Scanned: `src/**` (JavaScript and TypeScript) and the SQL migrations of the sibling `wumi-health` repo.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS =
  process.env.WUMI_MIGRATIONS_DIR ??
  resolve(ROOT, "../../../wumi-health/supabase/migrations");

/** One regex per class of identifier that must never reach a log line. */
const PHI = [
  [/\w*patient_?id\w*/i, "patient id"],
  [/\w*cnic\w*/i, "cnic"],
  [/\b(national_?id|identity_?number|id_?number)\w*/i, "national identifier"],
  [/\b(patient|first|last|full|display|given|family|middle)_?name\w*/i, "name"],
  [/\b(dob|date_?of_?birth|birth_?date|birthdate|birth_?year)\b/i, "date of birth"],
  [/\b(phone\w*|mobile\w*|msisdn|contact_?number)\b/i, "phone"],
  [/\w*cipher\w*/i, "ciphertext"],
  // An RPC payload carries whichever of the above the caller happened to send.
  [/\b(payload|params|args|formData|body|data)\b/i, "RPC payload"],
];

const TS_LOG = /\bconsole\.(log|error|warn|info|debug)\s*\(/g;
const SQL_LOG = /\braise\s+(notice|warning|info)\b/gi;

/** Statement text from `start`, to the matching `)` (JS) or `;` (SQL). */
function sliceParens(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return text.slice(start);
}

function sliceStatement(text, start) {
  let quote = null;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === "'") quote = ch;
    else if (ch === ";") return text.slice(start, i + 1);
  }
  return text.slice(start);
}

/** A comment marker before the match on its own line means the statement is commented out. */
function commentedOut(text, index) {
  const lineStart = text.lastIndexOf("\n", index) + 1;
  const before = text.slice(lineStart, index).trim();
  return ["//", "--", "*", "/*"].some((marker) => before.startsWith(marker));
}

export function scanText(text, file) {
  const re = file.endsWith(".sql") ? SQL_LOG : TS_LOG;
  const hits = [];
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (commentedOut(text, m.index)) continue;
    const statement = re === SQL_LOG
      ? sliceStatement(text, m.index)
      : sliceParens(text, text.indexOf("(", m.index));
    for (const [pattern, what] of PHI) {
      const found = statement.match(pattern);
      if (!found) continue;
      const line = text.slice(0, m.index).split("\n").length;
      hits.push({
        where: `${relative(process.cwd(), file)}:${line}`,
        what,
        token: found[0],
        snippet: statement.replace(/\s+/g, " ").slice(0, 120),
      });
      break;
    }
  }
  return hits;
}

function scan(file) {
  return scanText(readFileSync(file, "utf8"), file);
}

/**
 * A gate that only ever runs on a clean tree proves nothing. These planted violations and their clean
 * controls run on EVERY invocation, so a broken regex or a skipped scan fails the gate instead of
 * printing a reassuring "no identifier in a log statement".
 */
function selfTest() {
  const cases = [
    ["console.error('save failed', patient_id);", "self-test.ts", true, "TS identifier"],
    ["console.log('saved', requestId);", "self-test.ts", false, "TS clean control"],
    ["raise notice 'patient %', v_patient_id;", "self-test.sql", true, "SQL identifier"],
    ["raise notice 'saved %', v_request_id;", "self-test.sql", false, "SQL clean control"],
  ];
  const failures = cases.filter(([text, file, expected]) =>
    (scanText(text, file).length > 0) !== expected,
  );
  if (failures.length) {
    console.error("phi logs: SELF-TEST FAILED — the gate can no longer detect a planted violation: " +
      failures.map((f) => f[3]).join(", "));
    process.exit(1);
  }
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.([cm]?[jt]sx?|sql)$/.test(entry.name)) yield path;
  }
}

const files = [...walk(join(ROOT, "src"))];
if (existsSync(MIGRATIONS)) {
  for (const name of readdirSync(MIGRATIONS)) {
    if (name.endsWith(".sql")) files.push(join(MIGRATIONS, name));
  }
} else {
  // Fail CLOSED. The old warning let CI print "no identifier in a log statement" while scanning none of
  // the SQL. The migrations live in the sibling wumi-health repo; CI must check it out and set
  // WUMI_MIGRATIONS_DIR, exactly as the e2e job already does.
  console.error(
    `phi logs: migrations not found at ${MIGRATIONS} — refusing to claim the SQL half is clean. ` +
      `Set WUMI_MIGRATIONS_DIR to the checked-out wumi-health/supabase/migrations directory.`,
  );
  process.exit(1);
}

selfTest();
const hits = files.flatMap(scan);

if (hits.length) {
  console.error(
    "PHI in a log statement — log an id-free code and a request id, never the value:\n" +
      hits.map((h) => `${h.where}  ${h.what} (${h.token})  ${h.snippet}`).join("\n") +
      "\n\nSee docs/security/LOG-HYGIENE.md",
  );
  process.exit(1);
}

console.log(`phi logs: ${files.length} files scanned, no identifier in a log statement`);
