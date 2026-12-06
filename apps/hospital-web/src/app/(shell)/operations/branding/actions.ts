"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

const destination = "/operations/branding";

export async function saveFacilityBranding(form: FormData) {
  const client = await createServerSupabase();
  const facility = await selectedFacility(client);
  if (!facility) redirect(destination + "?status=denied");
  const file = form.get("logo");
  const upload = file instanceof File && file.size > 0;
  const remove = form.get("remove") === "on";
  const theme = form.get("theme");
  if (typeof theme !== "string" || !["", "dark", "light", "sky", "navy"].includes(theme)
    || (upload && (remove || file.size > 131072 || file.type !== "image/png"))) {
    redirect(destination + "?status=invalid");
  }
  let logo: Buffer | null = null;
  if (upload) {
    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 512 * 512, failOn: "warning" });
      const metadata = await image.metadata();
      if (metadata.format === "png" && (metadata.pages ?? 1) === 1 && metadata.width <= 512 && metadata.height <= 512) {
        logo = await image.png().toBuffer();
      }
    } catch {
      // Reject incomplete or undecodable logos.
    }
    if (!logo || logo.length > 131072) redirect(destination + "?status=invalid");
  }
  const { error } = await client.rpc("api_set_facility_branding", {
    p_facility_id: facility.id,
    p_theme: theme || null,
    p_logo_action: upload ? "replace" : remove ? "remove" : "keep",
    p_logo_base64: logo?.toString("base64") ?? null,
  });
  if (error) redirect(destination + "?status=" + (
    error.message.includes("invalid_argument") || error.code === "22023" ? "invalid" : "denied"
  ));
  revalidatePath("/", "layout");
  redirect(destination + "?status=saved");
}
