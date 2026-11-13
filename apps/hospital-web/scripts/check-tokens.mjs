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
  /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
const HEX = /#[0-9a-fA-F]{3,8}\b/;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (/\.(tsx?|css)$/.test(entry.name) && !path.endsWith("globals.css")) yield path;
  }
}

const hits = [];
for (const file of walk("src")) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      const match = line.match(PALETTE) ?? line.match(HEX);
      if (match) hits.push(`${file}:${i + 1}  ${match[0]}`);
    });
}

if (hits.length) {
  console.error("Hard-coded colour found — use a token from globals.css:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("design tokens: no palette literals or hex colours outside globals.css");
