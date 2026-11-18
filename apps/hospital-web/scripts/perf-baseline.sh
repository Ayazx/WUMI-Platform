#!/bin/zsh
# MASTER-007 Priority A — reproducible p50/p95/p99 for a zero-write read.
# Target api_list_specialties: STABLE, anon-granted, rate-limit exempt, no audit row or counter write.
# Loopback numbers are FLOORS, not clinic-LAN p95.
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH
set -eu
ROOT=/Users/mac/Founder-OS/WUMI/wumi-platform
OUT="$ROOT/docs/operations/perf-runs/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
URL=http://127.0.0.1:64321/rest/v1/rpc/api_list_specialties
ANON=$(grep '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$ROOT/apps/hospital-web/.env.local" | cut -d= -f2-)
printf '{"p_bookable_only":false}' > "$OUT/payload.json"

curl -s -o "$OUT/sample.json" -w '%{http_code}' -H "apikey: $ANON" -H 'Content-Type: application/json' \
  -d "@$OUT/payload.json" "$URL" > "$OUT/sample-status.txt"
[ "$(cat "$OUT/sample-status.txt")" = "200" ] || { echo "sample request failed" >&2; exit 1; }

ab -n 200 -c 1 -k -H "apikey: $ANON" -H 'Content-Type: application/json' \
  -p "$OUT/payload.json" -T application/json -g "$OUT/ab-c1.tsv" "$URL" > "$OUT/ab-c1.txt"
ab -n 200 -c 20 -k -H "apikey: $ANON" -H 'Content-Type: application/json' \
  -p "$OUT/payload.json" -T application/json -g "$OUT/ab-c20.tsv" "$URL" > "$OUT/ab-c20.txt"

python3 - "$OUT" <<'PY' > "$OUT/summary.json"
import json, math, pathlib, sys
out = pathlib.Path(sys.argv[1])
def pct(path):
    vals = sorted(float(line.rstrip().split(chr(9))[4]) for line in (out/path).read_text().splitlines()[1:])
    q = lambda p: vals[math.ceil(p * len(vals)) - 1]
    return {"n": len(vals), "p50_ms": round(q(.50), 2), "p95_ms": round(q(.95), 2),
            "p99_ms": round(q(.99), 2), "max_ms": round(vals[-1], 2)}
print(json.dumps({
  "target": "api_list_specialties", "url": "http://127.0.0.1:64321/rest/v1/rpc/api_list_specialties",
  "method": "POST", "concurrency_1": pct("ab-c1.tsv"), "concurrency_20": pct("ab-c20.tsv"),
  "sample_bytes": len((out/"sample.json").read_bytes()),
  "caveat": "loopback floors; not clinic-LAN p95; zero-write anon endpoint only"
}, indent=2))
PY
cat "$OUT/summary.json"
echo "artifacts: $OUT"
