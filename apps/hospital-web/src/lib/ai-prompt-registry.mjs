// Provider-independent AI prompt registry (P-10). Local foundation only.
// Deterministic IDs, versioned immutability, execution-record shape, and strict JSON-schema
// validation. This module never calls Anthropic/OpenAI/Gemini or any network provider.

function normType(t) {
  return String(t || "").toLowerCase();
}

export function validateJsonSchema(schema, value, path = "$") {
  const errors = [];
  const walk = (s, v, p) => {
    if (!s) return;
    if (Array.isArray(s)) {
      let ok = false;
      for (const alt of s) if (validateJsonSchema(alt, v, p).ok) { ok = true; break; }
      if (!ok) errors.push(`${p}: no oneOf variant matched`);
      return;
    }
    if (typeof s !== "object") return;
    if (Array.isArray(s)) return;
    if ("type" in s) {
      const ok = (() => {
        const t = normType(s.type);
        switch (t) {
          case "string": return typeof v === "string";
          case "number": return typeof v === "number";
          case "integer": return Number.isInteger(v);
          case "boolean": return typeof v === "boolean";
          case "array": return Array.isArray(v);
          case "object": return v && typeof v === "object" && !Array.isArray(v);
          case "null": return v === null;
          default: return true;
        }
      })();
      if (!ok) errors.push(`${p}: expected type ${s.type}`);
    }
    if (s.enum && !s.enum.some((x) => x === v)) errors.push(`${p}: value not in enum ${JSON.stringify(s.enum)}`);
    if (typeof v === "string") {
      if (typeof s.minLength === "number" && v.length < s.minLength) {
        errors.push(`${p}: string length must be >= ${s.minLength}`);
      }
      if (typeof s.pattern === "string" && !new RegExp(s.pattern).test(v)) {
        errors.push(`${p}: string does not match pattern ${s.pattern}`);
      }
    }
    if (typeof v === "number" && typeof s.minimum === "number" && v < s.minimum) {
      errors.push(`${p}: value must be >= ${s.minimum}`);
    }
    if (s.type === "object" && v && typeof v === "object" && !Array.isArray(v)) {
      const props = s.properties || {};
      for (const r of s.required || []) if (!(r in v)) errors.push(`${p}: required field ${r} missing`);
      for (const k of Object.keys(v)) {
        if (s.additionalProperties === false && !(k in props)) errors.push(`${p}: unexpected field ${k}`);
        if (k in props) walk(props[k], v[k], `${p}.${k}`);
      }
    }
    if (s.type === "array" && Array.isArray(v)) v.forEach((item, i) => walk(s.items, item, `${p}[${i}]`));
    // oneOf support: require exactly one matching variant.
    if (Array.isArray(s.oneOf)) {
      const matches = s.oneOf.filter((alt) => validateJsonSchema(alt, v, p).ok).length;
      if (matches !== 1) errors.push(`${p}: value must match exactly one of the oneOf schemas`);
    }
  };
  walk(schema, value, path);
  return { ok: errors.length === 0, errors };
}

function assertExecutionUsage({ model, tokensIn, tokensOut, costUsd, estimated }) {
  if (estimated && model != null) throw new Error("estimated_records_must_not_claim_a_model");
  if (tokensIn != null || tokensOut != null || costUsd != null) {
    if (!estimated && model == null) throw new Error("quantitative_usage_requires_estimated_flag_or_provider_values");
  }
}

export async function definePrompt({
  supabase, promptKey, name = "", purpose = "", category = "other",
  systemPrompt = "", instruction = "", inputSchema = {}, expectedOutputSchema = {}, variables = [],
}) {
  const r = await supabase.rpc("api_ai_prompt_define", {
    p_prompt_key: promptKey, p_name: name, p_purpose: purpose, p_category: category,
    p_system_prompt: systemPrompt, p_instruction: instruction,
    p_input_schema: inputSchema, p_expected_output_schema: expectedOutputSchema,
    p_variables: variables,
  });
  if (r.error) throw new Error(r.error.message || "define_failed");
  return r.data;
}

export async function publishPrompt({ supabase, promptKey, version }) {
  const r = await supabase.rpc("api_ai_prompt_publish", { p_prompt_key: promptKey, p_version: version });
  if (r.error) throw new Error(r.error.message || "publish_failed");
  return r.data;
}

export async function retirePrompt({ supabase, promptKey, version }) {
  const r = await supabase.rpc("api_ai_prompt_retire", { p_prompt_key: promptKey, p_version: version });
  if (r.error) throw new Error(r.error.message || "retire_failed");
  return r.data;
}

export async function resolvePrompt({ supabase, promptKey, versionHint = null }) {
  const r = await supabase.rpc("api_ai_prompt_resolve", { p_prompt_key: promptKey, p_version_hint: versionHint });
  if (r.error) throw new Error(r.error.message || "resolve_failed");
  return r.data;
}

export async function recordExecution({
  supabase, promptKey, promptVersion, workflowId, status = "accepted",
  inputSchemaVersion = null, outputSchemaVersion = null, model = null,
  tokensIn = null, tokensOut = null, costUsd = null, estimated = false,
  retryCount = 0, errorClassification = null, executionKey = null, traces = [],
}) {
  assertExecutionUsage({ model, tokensIn, tokensOut, costUsd, estimated });
  const r = await supabase.rpc("api_ai_execution_record", {
    p_prompt_key: promptKey, p_prompt_version: promptVersion, p_workflow_id: workflowId,
    p_input_schema_version: inputSchemaVersion, p_output_schema_version: outputSchemaVersion,
    p_status: status, p_model: model, p_tokens_in: tokensIn, p_tokens_out: tokensOut,
    p_cost_usd: costUsd, p_estimated: estimated, p_retry_count: retryCount,
    p_error_classification: errorClassification, p_execution_key: executionKey, p_traces: traces,
  });
  if (r.error) throw new Error(r.error.message || "execution_record_failed");
  return r.data;
}
