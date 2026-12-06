import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { publicErrorCode } from "@/lib/errors";
import { uploadProblem } from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Uploads for Track 3. Server Actions stop at 1 MB, and the auth cookie is httpOnly, so the
 * browser posts the file here and this handler writes it to storage with the person's own
 * session (storage policies decide, never a service key).
 *   kind = credential kind  → api_create_credential_upload_target, then practitioner-credentials
 *   kind = "profile_photo"  → re-encoded to WebP, then directory-public/practitioners/<id>/
 * shortcut: the proxy buffers at most 10 MB, so a file right at the 10 MB limit can fail to parse; raise proxyClientMaxBodySize if that bites.
 */
const reply = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ error: "file_too_large" }, 413);
  }
  const kind = String(form.get("kind") ?? "");
  const requestId = String(form.get("requestId") ?? "");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || !uuid.test(requestId)) return reply({ error: "invalid_argument" }, 400);

  if (kind === "profile_photo") {
    if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return reply({ error: "unsupported_mime" }, 415);
    }
    const { data: onboarding } = await supabase.rpc("api_get_my_practitioner_onboarding");
    const practitionerId = (onboarding as { practice?: { practitioner_id?: string } } | null)?.practice?.practitioner_id;
    if (!practitionerId) return reply({ error: "practitioner_not_verified" }, 409);
    let webp: Buffer;
    try {
      webp = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 6000 * 6000, failOn: "warning" })
        .rotate()
        .resize(800, 800, { fit: "cover" })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      return reply({ error: "unsupported_mime" }, 415);
    }
    const path = `practitioners/${practitionerId}/${randomUUID()}.webp`;
    const { error } = await supabase.storage.from("directory-public").upload(path, webp, { contentType: "image/webp", upsert: false });
    if (error) return reply({ error: "not_authorized" }, 403);
    return reply({ path });
  }

  const problem = uploadProblem(kind, file.type, file.size);
  if (problem) return reply({ error: problem }, 400);
  const { data, error } = await supabase.rpc("api_create_credential_upload_target", {
    p_kind: kind,
    p_mime: file.type,
    p_size_bytes: file.size,
    p_request_id: requestId,
  });
  if (error) return reply({ error: publicErrorCode(error.message) }, 400);
  const target = data as { document_id: string; bucket: string; path: string };
  const stored = await supabase.storage.from(target.bucket).upload(target.path, file, { contentType: file.type, upsert: false });
  // A replayed requestId returns the same target; the object is already there, which is fine.
  if (stored.error && !/exists|duplicate/i.test(stored.error.message)) return reply({ error: "request_failed" }, 502);
  return reply({ document_id: target.document_id, name: file.name });
}
