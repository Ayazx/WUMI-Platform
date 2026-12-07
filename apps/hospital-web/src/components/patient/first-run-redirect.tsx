"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Sends a brand-new patient account from the portal home page to the welcome branch. The layout only
 * renders this when the server says the first question is unanswered and "Not now" was not chosen;
 * it runs client-side because a layout cannot read the current path.
 */
export function FirstRunRedirect() {
  const pathname = usePathname();
  const router = useRouter();
  // Only the home page sends them to the welcome flow. A menu link they press must open that page,
  // not load it and then jump back to the first question.
  const home = pathname === "/patient";
  useEffect(() => {
    if (home) router.replace("/patient/welcome");
  }, [home, router]);
  return null;
}
