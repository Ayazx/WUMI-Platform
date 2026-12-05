"use client";

import { useEffect } from "react";
import { PrintButton } from "@/components/print-button";

export function LabReportPrint() {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    function prepare() {
      for (const panel of document.querySelectorAll<HTMLDetailsElement>(
        "details[data-lab-report]:not([open])",
      )) {
        panel.open = true;
        opened.push(panel);
      }
    }
    function restore() {
      for (const panel of opened) panel.open = false;
      opened = [];
    }
    window.addEventListener("beforeprint", prepare);
    window.addEventListener("afterprint", restore);
    return () => {
      window.removeEventListener("beforeprint", prepare);
      window.removeEventListener("afterprint", restore);
      restore();
    };
  }, []);
  return <PrintButton label="Print lab reports" />;
}
