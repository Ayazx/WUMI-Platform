"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  type CatalogSnapshot,
  type RowError,
  COUNTRY_AUTHORITIES,
  isDigest,
  normalizeDigest,
  parseSnapshot,
  sha256Hex,
} from "./snapshot";

const path = "/platform/catalog-import";

export type ImportState = {
  stage?: "dry_run" | "published";
  ok?: boolean;
  code?: string;
  digest?: string;
  canonical?: string;
  runId?: string;
  rowCount?: number;
  validRowCount?: number;
  errorCount?: number;
  errors?: RowError[];
  releaseId?: string;
  replayed?: boolean;
  withdrawnPriorReleaseId?: string | null;
};

type Prepared = { snapshot: CatalogSnapshot; digest: string; country: string } | { failure: ImportState };

/** The integrity and structure gate both actions share. The raw text never leaves this server except as the parsed snapshot. */
async function prepare(form: FormData): Promise<Prepared> {
  const raw = String(form.get("snapshot") ?? "");
  const format = form.get("format") === "csv" ? "csv" : "json";
  const country = String(form.get("country") ?? "").trim().toUpperCase();
  const expected = normalizeDigest(String(form.get("expectedSha256") ?? ""));
  if (!Object.hasOwn(COUNTRY_AUTHORITIES, country) || !raw.trim() || !isDigest(expected)) {
    return { failure: { code: "invalid_argument" } };
  }
  // A submitted <textarea> always arrives with CRLF line breaks (HTML form encoding), while the browser
  // hashed the LF text the operator saw. Accept the LF form only when it is the exact verified digest.
  const lf = raw.replace(/\r\n/g, "\n");
  const text = (await sha256Hex(raw)) !== expected && (await sha256Hex(lf)) === expected ? lf : raw;
  const digest = await sha256Hex(text);
  if (digest !== expected) return { failure: { code: "checksum_mismatch", digest } };
  const { snapshot, errors } = parseSnapshot(text, format, {
    countryCode: country,
    sourceUrl: String(form.get("sourceUrl") ?? ""),
    sourceVersion: String(form.get("sourceVersion") ?? ""),
    validUntil: String(form.get("validUntil") ?? ""),
  });
  if (!snapshot || errors.length > 0) {
    return { failure: { code: "snapshot_rejected", digest, errors: errors.slice(0, 200), errorCount: errors.length } };
  }
  return { snapshot, digest, country };
}

type RpcResult = {
  ok?: boolean;
  run_id?: string;
  release_id?: string;
  row_count?: number;
  valid_row_count?: number;
  error_count?: number;
  errors?: RowError[];
  canonical_sha256?: string;
  replayed?: boolean;
  withdrawn_prior_release_id?: string | null;
};

export async function dryRunCatalogSnapshot(_previous: ImportState, form: FormData): Promise<ImportState> {
  const prepared = await prepare(form);
  if ("failure" in prepared) return prepared.failure;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_publish_medication_catalog_release", {
    p_country_code: prepared.country,
    p_snapshot: prepared.snapshot,
    p_payload_sha256: prepared.digest,
    p_dry_run: true,
  });
  if (error) return { code: error.message, digest: prepared.digest };
  const result = (data ?? {}) as RpcResult;
  revalidatePath(path);
  return {
    stage: "dry_run",
    ok: result.ok === true,
    code: result.ok === true ? undefined : "snapshot_rejected",
    digest: prepared.digest,
    canonical: result.canonical_sha256,
    runId: result.run_id,
    rowCount: result.row_count,
    validRowCount: result.valid_row_count,
    errorCount: result.error_count,
    errors: result.errors ?? [],
  };
}

export async function publishCatalogSnapshot(_previous: ImportState, form: FormData): Promise<ImportState> {
  if (form.get("confirm") !== "on") return { code: "confirmation_required" };
  const prepared = await prepare(form);
  if ("failure" in prepared) return prepared.failure;
  if (normalizeDigest(String(form.get("reviewedSha256") ?? "")) !== prepared.digest) {
    return { code: "snapshot_changed", digest: prepared.digest };
  }
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_publish_medication_catalog_release", {
    p_country_code: prepared.country,
    p_snapshot: prepared.snapshot,
    p_payload_sha256: prepared.digest,
    p_dry_run: false,
  });
  if (error) return { code: error.message, digest: prepared.digest };
  const result = (data ?? {}) as RpcResult;
  if (result.ok !== true) return { code: "request_failed", digest: prepared.digest };
  revalidatePath(path);
  return {
    stage: "published",
    ok: true,
    digest: prepared.digest,
    canonical: result.canonical_sha256,
    runId: result.run_id,
    releaseId: result.release_id,
    rowCount: result.row_count,
    replayed: result.replayed === true,
    withdrawnPriorReleaseId: result.withdrawn_prior_release_id ?? null,
  };
}

export async function withdrawCatalogRelease(form: FormData) {
  const releaseId = String(form.get("releaseId") ?? "").trim();
  const reason = String(form.get("reason") ?? "").trim();
  if (form.get("confirm") !== "on") redirect(`${path}?err=confirmation_required`);
  if (reason.length < 10 || reason.length > 600) redirect(`${path}?err=reason_required`);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_withdraw_medication_catalog_release", {
    p_release_id: releaseId,
    p_reason: reason,
  });
  if (error || data?.ok !== true) redirect(`${path}?err=${encodeURIComponent(error?.message ?? "request_failed")}`);
  revalidatePath(path);
  redirect(`${path}?ok=withdrawn`);
}
