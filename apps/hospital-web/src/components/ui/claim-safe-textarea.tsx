"use client";

import type { TextareaHTMLAttributes } from "react";
import { PROHIBITED_CLAIM } from "@/lib/public-directory.mjs";

/** A textarea that refuses PMDC-prohibited claims in the browser, before the form is sent and cleared. */
export function ClaimSafeTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      onInput={(e) => {
        const word = e.currentTarget.value.match(PROHIBITED_CLAIM)?.[0];
        e.currentTarget.setCustomValidity(word ? `Remove “${word}”: PMDC rules do not allow claims like this in a public profile.` : "");
      }}
    />
  );
}
