"use client";

import { useLayoutEffect } from "react";

export function FacilityThemeSync({ theme }: { theme?: string | null }) {
  useLayoutEffect(() => {
    const sync = () => {
      window.wumiApplyRouteTheme?.();
      window.dispatchEvent(new Event("wumi-theme-change"));
    };
    sync();
    return () => {
      queueMicrotask(sync);
    };
  }, [theme]);
  return null;
}
