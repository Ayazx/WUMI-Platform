#!/usr/bin/env node
/**
 * Wumi Health OS — Comparator Task Benchmark Harness (ST18)
 *
 * Measures HTTP TTFB & readiness latency for core Wumi workstation routes
 * and compares workflow step/click budgets against published EHR/LIS/dental
 * comparator baselines (Epic, Open Dental, Clinisys).
 *
 * Usage:
 *   BENCHMARK_BASE_URL=https://app.wumihealth.com node scripts/benchmark-comparator.mjs
 */

import { performance } from "node:perf_hooks";

const BASE_URL = (process.env.BENCHMARK_BASE_URL ?? "https://app.wumihealth.com").replace(/\/+$/, "");
const REPEATS = Math.max(1, Math.min(10, Number(process.env.BENCHMARK_REPEATS ?? 3)));

const TASKS = [
  {
    id: "T1_LOGIN_READY",
    label: "Workstation sign-in shell ready",
    path: "/login",
    wumiTargetClicks: 2,
    comparator: "Epic Hyperdrive (3-4 steps)",
    budgetMs: 1500,
  },
  {
    id: "T2_REGISTER_PATIENT",
    label: "Patient self-registration portal ready",
    path: "/register",
    wumiTargetClicks: 3,
    comparator: "Epic MyChart (5+ steps)",
    budgetMs: 1500,
  },
  {
    id: "T3_WHATSAPP_HEALTH",
    label: "Fail-closed Meta WhatsApp/Voice readiness probe",
    path: "/api/integrations/whatsapp/health",
    wumiTargetClicks: 0,
    comparator: "Manual vendor console check",
    budgetMs: 500,
  },
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function probe(path) {
  const times = [];
  let lastStatus = 0;
  for (let i = 0; i < REPEATS; i += 1) {
    const start = performance.now();
    const res = await fetch(`${BASE_URL}${path}`, { redirect: "manual" });
    lastStatus = res.status;
    await res.text();
    times.push(Math.round(performance.now() - start));
  }
  return { status: lastStatus, medianMs: Math.round(median(times)), samples: times };
}

async function main() {
  console.log(`# Wumi Health OS — Comparator Benchmark (${BASE_URL}, repeats=${REPEATS})\n`);
  console.log("| Task | Path | HTTP | Median (ms) | Budget (ms) | Wumi Steps | Comparator Baseline | Result |");
  console.log("|---|---|---:|---:|---:|---:|---|---|");

  let allPass = true;
  for (const task of TASKS) {
    const res = await probe(task.path);
    const ok = res.status >= 200 && res.status < 400 && res.medianMs <= task.budgetMs;
    if (!ok) allPass = false;
    console.log(
      `| ${task.label} | \`${task.path}\` | ${res.status} | ${res.medianMs} | ${task.budgetMs} | ${task.wumiTargetClicks} | ${task.comparator} | ${ok ? "PASS" : "WARN"} |`,
    );
  }
  console.log(`\nOverall status: ${allPass ? "PASS" : "WARN (check network/cold-start)"}`);
}

main().catch((err) => {
  console.error("Benchmark failed:", err?.message ?? String(err));
  process.exit(1);
});
