import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(".next/static/chunks");
// Webpack's default maxAssetSize is an advisory reference (decimal bytes).
const advisory = 250_000;

function measure(path) {
  const bytes = readFileSync(path);
  return { chunk: relative(root, path), raw: bytes.length, gzip: gzipSync(bytes).length };
}

/** Modern JS actually requested by a fresh page, measured against the matching webpack build. */
export function routeBundle(paths) {
  const chunks = [...new Set(paths)].map(urlPath => {
    if (!urlPath.startsWith("/_next/static/chunks/")) throw new Error("Unexpected script URL: " + urlPath);
    const file = resolve(root, "./" + decodeURIComponent(urlPath.slice("/_next/static/chunks/".length)));
    if (!file.startsWith(root + sep)) throw new Error("Unexpected chunk path: " + urlPath);
    return measure(file);
  });
  if (!chunks.length) throw new Error("No production client chunks were observed");
  return { chunks, raw: chunks.reduce((sum, c) => sum + c.raw, 0), gzip: chunks.reduce((sum, c) => sum + c.gzip, 0) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const chunks = readdirSync(root, { recursive: true }).filter(file => file.endsWith(".js"))
    .map(file => measure(join(root, file))).sort((a, b) => b.raw - a.raw);
  if (!chunks.length) throw new Error("No production client chunks found");
  for (const chunk of chunks) {
    console.log(`${chunk.raw} raw bytes  ${chunk.gzip} gzip bytes  ${chunk.chunk}${chunk.raw > advisory ? "  OVERSIZED" : ""}`);
  }
  console.log(`${chunks.filter(c => c.raw > advisory).length}/${chunks.length} client chunks exceed ${advisory} raw bytes (webpack advisory).`);
}
