# Performance Testing

Doc ID: WUMI-QA-005 · v1.0 · One measurement exists; the rest are plans.

## 1. What was measured (2026-11-08, dev machine, seeded data)

| Measurement | Value | Method |
|---|---|---|
| `count(*)` patients | 0.128 ms | `explain (analyze)` |
| `count(*)` appointments | 0.172 ms | same |
| `count(*)` observations | 0.118 ms | same |
| `count(*)` audit_log | 0.194 ms | same |
| Workstation static JS | 824 KB | `du -sh .next/static` |
| Largest JS chunk | 224 KB | `find -size +100k` |
| Production build | ~6 s | `next build` |
| pgTAP full suite | 9 s wallclock | `supabase test db` |
| Playwright suite | 8 s / 7 tests | `playwright test` |

The dataset is tiny (tens of rows), so these are floors. They prove nothing
about a clinic with 40,000 encounters.

## 2. What must be measured before a budget is enforced

1. **RPC round trip** — server action start to response, p50/p95, recorded as a
   `Server-Timing` header per RPC.
2. **Route render** — Playwright trace `responseEnd → largestContentfulPaint`.
3. **Query plan** — `explain (analyze, buffers)` for every list RPC at 100k rows
   of synthetic data.
4. **Concurrency** — 20 simultaneous queue reads, 5 simultaneous payment writes
   for one invoice.
5. **Mobile cold start** — `flutter drive` on the `wumi34` AVD (mid-range class).

Until item 1 exists, every UI number in the thresholds registry is an intention.

## 3. Device classes

| Class | Target device | Budget multiplier |
|---|---|---|
| Low-end Android | 2 GB RAM, 2019 chip | 2× the mid-range budget |
| Mid-range Android | 4 GB RAM, 2022 chip | baseline |
| Institutional desktop | 4-core, 8 GB, wired | 0.5× baseline |
| Clinic LAN | 100 Mbps, 30 ms RTT | baseline |
| Degraded | 3G, 400 ms RTT | read paths only, no write promise |

## 4. Load test plan (not built)

- Generate 100k encounters / 400k observations / 20k invoices synthetically.
- Run each list RPC 100 times, record p50/p95/p99 and the plan.
- Assert: no sequential scan on a table above 100k rows in a list path.
- Assert: the queue board stays under 1.5 s p95 at 50 appointments/day/provider.

## 5. Rejection rules

- A route 3× over budget for 10 minutes in production is an incident.
- Any query doing a sequential scan on a large table in a list RPC is rejected
  in review, regardless of current speed.
- Any client-side pagination of a server list is rejected (R-16).
- Any UI blocking call over 100 ms is rejected.
