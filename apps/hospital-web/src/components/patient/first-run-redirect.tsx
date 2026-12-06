"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Sends a brand-new patient account to the welcome branch from any portal page. The layout only
 * renders this when the server says the first question is unanswered and "Not now" was not chosen;
 * it runs client-side because a layout cannot read the current path.
 */
export function FirstRunRedirect() {
  const pathname = usePathname();
  const router = useRouter();
  const inFlow = pathname.startsWith("/patient/welcome");
  useEffect(() => {
    if (!inFlow) router.replace("/patient/welcome");
  }, [inFlow, router]);
  return null;
}
