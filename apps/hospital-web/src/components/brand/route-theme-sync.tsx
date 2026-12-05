"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

declare global {
  interface Window {
    wumiApplyRouteTheme?: () => void;
  }
}

/** The root layout persists while a sign-in link or action crosses between shells. */
export function RouteThemeSync() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    window.wumiApplyRouteTheme?.();
  }, [pathname]);
  return null;
}
