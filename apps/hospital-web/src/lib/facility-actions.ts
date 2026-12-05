"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { defaultCapabilityCache } from "./dashboard-nav";
import { readFacilities, ACTIVE_ORG_COOKIE, CONTEXT_COOKIES } from "./facility-context";
import { createServerSupabase } from "./supabase/server";

/**
 * ADR-0016 S-5. Switching facility is a context boundary: the chosen org must
 * be one of the caller's current memberships, patient/encounter/invoice/inbox
 * context is dropped, every cached route is invalidated, and the user lands on
 * the overview with no patient id in the URL.
 */
export async function switchFacility(formData: FormData) {
  const organizationId = String(formData.get("organizationId") ?? "");
  const supabase = await createServerSupabase();
  const facilities = await readFacilities(supabase);
  if (!organizationId || !facilities.some((row) => row.organization_id === organizationId)) {
    redirect("/?err=facility_not_available");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id) {
    defaultCapabilityCache.invalidateUser(user.id);
  }

  const store = await cookies();
  store.set(ACTIVE_ORG_COOKIE, organizationId, {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  for (const name of CONTEXT_COOKIES) store.delete(name);

  revalidatePath("/", "layout");
  redirect("/");
}
