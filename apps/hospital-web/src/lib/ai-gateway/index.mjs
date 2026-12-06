// Wumi AI gateway (A-01..A-07, AIS-01..AIS-08). The ONLY place product code reaches a model.
//
// What it guarantees, in order, for every task:
//   1. The task is known (closed list) and its server-side feature flag is on. The flag lives in the
//      database (authz.feature_flags); `prepare` is the task's permission-checked RPC that refuses
//      `feature_disabled` before anything else happens (A-01).
//   2. The prompt comes from the registry and is PUBLISHED (A-02). No prompt text lives in this code.
//   3. Egress goes only to allow-listed HTTPS hosts (AIS-06); unknown hosts fail closed.
//   4. Output is parsed and validated against the task schema; any failure is a rejection, never a
//      partial answer (A-03). Errors are normalised to { code, retryable, detail } (A-04).
//   5. Budgets are enforced by the task's prepare RPC (per user and platform, A-05/AIS-05).
//   6. Only hashes are logged (AIS-08). The task's record RPC writes ai_executions and the A-06 audit row.
//
// No provider is wired live (founder decision D-8; release blockers C1..C5 are [BLOCKED]). The default
// provider refuses with `provider_not_configured`; the offline fixture provider drives the evaluation
// harness and the unit tests.

import { createHash, randomUUID } from "node:crypto";

export const GATEWAY_ERRORS = Object.freeze({
  unknown_task: { retryable: false, status: 404 },
  feature_disabled: { retryable: false, status: 503 },
  prompt_not_published: { retryable: false, status: 503 },
  provider_not_configured: { retryable: false, status: 503 },
  egress_not_allowed: { retryable: false, status: 502 },
  ai_budget_exceeded: { retryable: true, status: 429 },
  rate_limited: { retryable: true, status: 429 },
  provider_timeout: { retryable: true, status: 504 },
  provider_error: { retryable: true, status: 502 },
  schema_invalid: { retryable: false, status: 502 },
  session_not_found: { retryable: false, status: 404 },
  session_closed: { retryable: false, status: 409 },
  not_authenticated: { retryable: false, status: 401 },
  invalid_argument: { retryable: false, status: 400 },
});

/** A-04: every failure leaves the gateway in one shape. Unknown messages never leak. */
export function normalizeError(err) {
  const raw = typeof err === "string" ? err : err?.code || err?.message || "";
  const code = Object.hasOwn(GATEWAY_ERRORS, raw) ? raw : "provider_error";
  return { code, retryable: GATEWAY_ERRORS[code].retryable, detail: code };
}

export function sha256Hex(text) {
  return createHash("sha256").update(String(text), "utf8").digest("hex");
}

/** AIS-06: HTTPS only, exact host match against the allow-list. */
export function assertAllowedHost(url, allowList) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw Object.assign(new Error("egress_not_allowed"), { code: "egress_not_allowed" });
  }
  const hosts = new Set((allowList ?? []).map((h) => String(h).toLowerCase()));
  if (parsed.protocol !== "https:" || !hosts.has(parsed.hostname.toLowerCase())) {
    throw Object.assign(new Error("egress_not_allowed"), { code: "egress_not_allowed" });
  }
  return parsed;
}

/** Every adapter's network call goes through this, so the allow-list cannot be skipped. */
export function guardedFetch(url, init, { allowList, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  assertAllowedHost(url, allowList);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  return fetchImpl(url, { ...init, redirect: "error", signal: ctl.signal })
    .catch((e) => {
      throw Object.assign(new Error(e?.name === "AbortError" ? "provider_timeout" : "provider_error"), {
        code: e?.name === "AbortError" ? "provider_timeout" : "provider_error",
      });
    })
    .finally(() => clearTimeout(timer));
}

/** The provider interface: `complete({ system, input, maxOutputTokens }) → { text, model, tokensIn, tokensOut }`. */
export function createUnconfiguredProvider() {
  return {
    name: "unconfigured",
    async complete() {
      throw Object.assign(new Error("provider_not_configured"), { code: "provider_not_configured" });
    },
  };
}

/** Offline provider for CI and the evaluation harness: answers from recorded fixtures by input hash or key. */
export function createFixtureProvider(lookup, { model = "fixture-v1" } = {}) {
  return {
    name: "fixture",
    async complete({ input, fixtureKey }) {
      const text = lookup(fixtureKey ?? sha256Hex(input));
      if (text == null) throw Object.assign(new Error("provider_error"), { code: "provider_error" });
      return { text: typeof text === "string" ? text : JSON.stringify(text), model, tokensIn: null, tokensOut: null };
    },
  };
}

/**
 * Pick the provider from the environment. Only `fixture` (tests) or nothing is supported until a
 * signed DPA exists (C1). A real adapter added later must call guardedFetch with its allow-list.
 */
export function resolveProvider(env = process.env) {
  if (env.WUMI_AI_PROVIDER === "fixture" && env.NODE_ENV !== "production") {
    return createFixtureProvider(() => null);
  }
  return createUnconfiguredProvider();
}

/** Fill `{{name}}` slots from the registry instruction. Values are JSON-encoded, so text cannot break out. */
export function renderInstruction(template, vars) {
  return String(template).replace(/\{\{([a-z_]+)\}\}/g, (_, name) => {
    const v = vars[name];
    return v === undefined || v === null ? "null" : JSON.stringify(v);
  });
}

/**
 * Run one gateway task. Dependencies are injected so the same code path runs in the route, in a
 * server action and in unit tests:
 *   prepare()               → { prompt: { prompt_key, version, system_prompt, instruction, output_schema }, context }
 *   record(execId, output, meta) → post-validated result from the database
 *   validate(obj, context)  → { ok, errors }
 */
export async function runTask({ task, prepare, record, validate, buildVars, provider, maxOutputTokens = 400 }) {
  if (!task || typeof prepare !== "function" || typeof record !== "function") {
    return { ok: false, error: normalizeError("unknown_task") };
  }
  let prepared;
  try {
    prepared = await prepare();
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }

  const { prompt, context } = prepared;
  const input = renderInstruction(prompt.instruction, buildVars(context));
  const inputHash = sha256Hex(`${prompt.system_prompt}\n${input}`);
  const executionId = randomUUID();
  const started = Date.now();

  let output = null;
  let meta = { input_hash: inputHash };
  try {
    const res = await provider.complete({ system: prompt.system_prompt, input, maxOutputTokens });
    meta = { ...meta, model: res.model, tokens_in: res.tokensIn, tokens_out: res.tokensOut };
    let parsed;
    try {
      parsed = JSON.parse(res.text);
    } catch {
      throw Object.assign(new Error("schema_invalid"), { code: "schema_invalid" });
    }
    const v = validate(parsed, context);
    if (!v.ok) throw Object.assign(new Error("schema_invalid"), { code: "schema_invalid" });
    output = parsed;
  } catch (e) {
    const err = normalizeError(e);
    // Nothing was executed, so there is nothing to record.
    if (err.code === "provider_not_configured" || err.code === "egress_not_allowed") return { ok: false, error: err };
    meta = { ...meta, error_code: err.code };
  }
  meta.latency_ms = Date.now() - started;

  try {
    const result = await record(executionId, output, meta);
    return { ok: true, executionId, fallback: output === null, result };
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }
}
