/**
 * Constitution 07 — Brand, Domain, React 19 Hydration & Auth Portal Guardrail.
 *
 * Enforces:
 *   B-01: No legacy hand-coded geometric polyline "W" logo SVGs.
 *   B-02: No user-facing `.vercel.app` URLs in `src/`.
 *   B-03: No 4-theme `ThemeToggle` or banned marketing boilerplate on `/login*` or `/register*`.
 *   R-19: No `<title>` inside inline `<svg>` (triggers React 19 hydration error #418).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";

const VERCEL_URL = /\.vercel\.app\b/gi;
const LEGACY_POLYLINE_W = /M3\s+7l3\.5\s+10L12\s+9|M6\.5\s+9\.25L9\.2\s+15\.25/g;
const SVG_WITH_TITLE = /<svg\b[^>]*>[\s\S]*?<title\b/gi;
const THEME_TOGGLE_IMPORT_OR_USE = /\bThemeToggle\b/g;
const BANNED_AUTH_MARKETING = /AAL2 session elevation|AAL2 Enforcement|Clinical Infrastructure/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.([cm]?[jt]sx?|css|html)$/.test(entry.name)) yield path;
  }
}

function isAuthRoute(file) {
  const normalized = file.split(sep).join("/");
  return (
    normalized.includes("src/app/login/") ||
    normalized.includes("src/app/register/") ||
    normalized.endsWith("src/app/login/page.tsx") ||
    normalized.endsWith("src/app/register/page.tsx")
  );
}

export function findViolations(text, file) {
  const hits = [];
  const lines = text.split("\n");

  // Multi-line check for <svg>...<title>
  if (/\.([cm]?[jt]sx|html)$/.test(file)) {
    for (const match of text.matchAll(SVG_WITH_TITLE)) {
      const lineNum = text.slice(0, match.index ?? 0).split("\n").length;
      hits.push(`${file}:${lineNum}  [R-19] <title> inside <svg> causes React 19 hydration #418; use aria-label or <desc>`);
    }
  }

  const inAuth = isAuthRoute(file);

  lines.forEach((line, i) => {
    const ln = i + 1;
    for (const match of line.matchAll(VERCEL_URL)) {
      hits.push(`${file}:${ln}  [B-02] Forbidden .vercel.app URL: ${match[0]}`);
    }
    for (const match of line.matchAll(LEGACY_POLYLINE_W)) {
      hits.push(`${file}:${ln}  [B-01] Forbidden legacy polyline W logo: ${match[0]}`);
    }
    if (inAuth) {
      for (const match of line.matchAll(THEME_TOGGLE_IMPORT_OR_USE)) {
        hits.push(`${file}:${ln}  [B-03] Forbidden 4-theme ThemeToggle in auth route: ${match[0]}`);
      }
      for (const match of line.matchAll(BANNED_AUTH_MARKETING)) {
        hits.push(`${file}:${ln}  [B-03] Forbidden marketing copy in auth route: "${match[0]}"`);
      }
    }
  });

  return hits;
}

// Self-tests: guarantee every rule catches a planted violation and permits clean controls.
const selfTests = [
  [findViolations('const url = "https://wumi-workstation.vercel.app/login";', "src/lib/x.ts"), true, "B-02 vercel.app"],
  [findViolations('const url = "https://app.wumihealth.com/login";', "src/lib/x.ts"), false, "B-02 clean domain"],
  [findViolations('<svg viewBox="0 0 24 24"><path d="M3 7l3.5 10L12 9" /></svg>', "src/components/nav.tsx"), true, "B-01 legacy W"],
  [findViolations('<svg aria-label="Icon"><title>Bad</title><path d="M0 0" /></svg>', "src/components/chart.tsx"), true, "R-19 svg title"],
  [findViolations('<svg aria-label="Icon"><desc>Good</desc><path d="M0 0" /></svg>', "src/components/chart.tsx"), false, "R-19 clean svg"],
  [findViolations('import { ThemeToggle } from "@/components/theme-toggle";', "src/app/login/page.tsx"), true, "B-03 ThemeToggle in auth"],
  [findViolations('<p>AAL2 session elevation</p>', "src/app/login/mfa/page.tsx"), true, "B-03 banned auth copy"],
  [findViolations('import { ThemeToggle } from "@/components/theme-toggle";', "src/components/nav.tsx"), false, "B-03 ThemeToggle allowed in shell"],
];

const failedSelfTests = selfTests.filter(([hits, expected]) => (hits.length > 0) !== expected);
if (failedSelfTests.length > 0) {
  console.error(
    "brand & UI rules: SELF-TEST FAILED — " + failedSelfTests.map((t) => t[2]).join(", "),
  );
  process.exit(1);
}

const allHits = [];
for (const file of walk("src")) {
  allHits.push(...findViolations(readFileSync(file, "utf8"), file));
}

if (allHits.length > 0) {
  console.error("Brand & UI constitution violation(s) found:\n" + allHits.join("\n"));
  process.exit(1);
}

console.log("brand & UI rules: PASS (0 .vercel.app URLs, 0 legacy W marks, 0 <svg><title>, auth theme & copy clean)");
