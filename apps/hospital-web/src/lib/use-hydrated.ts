"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * True only after hydration. Server render returns false, client returns true.
 * Used to keep a submit disabled until its handler exists, without the
 * setState-in-effect anti-pattern (react-hooks/set-state-in-effect).
 */
export const useHydrated = () =>
  useSyncExternalStore(noop, () => true, () => false);
