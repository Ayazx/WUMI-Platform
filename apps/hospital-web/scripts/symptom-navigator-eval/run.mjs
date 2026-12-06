// Usage: node scripts/symptom-navigator-eval/run.mjs [fixtures/fixture-v1.json]
// Prints the metric table and exits 1 when a release-blocking metric fails.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateVignette, formatTable, scoreRun } from "./harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const load = (p) => JSON.parse(readFileSync(resolve(here, p), "utf8"));

const { vignettes, status } = load("vignettes.json");
const fixtures = load(process.argv[2] ?? "fixtures/fixture-v1.json");
const catalogue = load("catalogue.json");

const results = vignettes.map((v) => evaluateVignette(v, fixtures.outputs[v.id], catalogue));
const score = scoreRun(vignettes, results);

console.log(`Vignette set: ${status}`);
console.log(`Fixtures: ${fixtures.model} — ${fixtures.status}\n`);
console.log(formatTable(score));
process.exitCode = score.release_blocked ? 1 : 0;
