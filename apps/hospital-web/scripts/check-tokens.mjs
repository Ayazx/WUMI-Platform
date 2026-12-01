/**
 * G-75 — design tokens only. Colour belongs in `globals.css`; a route that reaches for
 * `red-300` or `#450a0a` hard-codes one shade of one palette into one screen, and the
 * next screen picks a slightly different one. This gate is a grep, not a linter: it has
 * no opinions, it just refuses the literals.
 *
 * Allowed: `globals.css` (where the tokens are defined) and anything outside `src/`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PALETTE =
  /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
// Tailwind's black and white have no numeric shade. Keep font-black (weight) legal.
const UNSHADED = /\b(?:bg|text|border(?:-[xytesrbl])?|divide|outline|ring(?:-offset)?|inset-ring|shadow|inset-shadow|drop-shadow|decoration|accent|caret|fill|stroke|from|via|to|placeholder|color)-(?:black|white)\b/g;
const HEX = /#[0-9a-fA-F]{3,8}\b/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.([cm]?[jt]sx?|css|svg)$/.test(entry.name) && path !== join("src", "app", "globals.css")) yield path;
  }
}

export function findLiterals(text, file) {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    for (const pattern of [PALETTE, UNSHADED, HEX]) {
      for (const match of line.matchAll(pattern)) hits.push(`${file}:${i + 1}  ${match[0]}`);
    }
  });
  return hits;
}

// A clean-tree-only grep proves nothing: a broken regex still prints the reassuring line below.
// These planted violations run on every invocation.
const selfTest = [
  [findLiterals('className="text-red-300"', "self-test.tsx"), true, "palette literal"],
  [findLiterals('className="text-white"', "self-test.tsx"), true, "white palette literal"],
  [findLiterals('className="print:border-black/50"', "self-test.tsx"), true, "print palette literal"],
  [findLiterals('className="font-black text-ink"', "self-test.tsx"), false, "font weight control"],
  [findLiterals('style={{ color: "#450a0a" }}', "self-test.tsx"), true, "hex literal"],
  [findLiterals('className="text-danger border-line"', "self-test.tsx"), false, "token control"],
];
const failed = selfTest.filter(([hits, expected]) => (hits.length > 0) !== expected);
if (failed.length) {
  console.error("design tokens: SELF-TEST FAILED — the gate can no longer detect a planted literal: " +
    failed.map((f) => f[2]).join(", "));
  process.exit(1);
}

const hits = [];
for (const file of walk("src")) {
  hits.push(...findLiterals(readFileSync(file, "utf8"), file));
}

if (hits.length) {
  console.error("Hard-coded colour found — use a token from globals.css:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("design tokens: no palette literals or hex colours outside globals.css");
