"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

declare global {
  interface Window {
    wumiHydrated?: boolean;
    wumiPending?: { clear: () => void };
  }
}

/**
 * Runs from <head> before React loads, so a press shows at once even on a slow phone: the pressed
 * link or button dims (data-wumi-pending, aria-busy) and a bar runs along the top of the screen.
 * It clears when the next screen arrives (PendingFeedback below), when a server action that does
 * not navigate settles, or after 15 s.
 */
export const PENDING_FEEDBACK_SCRIPT = String.raw`
(function () {
  var root = document.documentElement, marked = null, timer = 0, inflight = 0, lastPress = 0, lastSubmitter = null;
  function clear() {
    clearTimeout(timer);
    root.removeAttribute("data-wumi-busy");
    if (marked) { marked.removeAttribute("data-wumi-pending"); marked.removeAttribute("aria-busy"); marked = null; }
  }
  function busy(el) {
    clear();
    root.setAttribute("data-wumi-busy", "");
    if (el && el.setAttribute) { marked = el; el.setAttribute("data-wumi-pending", ""); el.setAttribute("aria-busy", "true"); }
    timer = setTimeout(clear, 15000);
  }
  window.wumiPending = { clear: clear };
  document.addEventListener("click", function (e) {
    lastPress = Date.now();
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname.indexOf("/api/") === 0) return;
    if (u.pathname === location.pathname && u.search === location.search) return;
    busy(a);
  });
  document.addEventListener("submit", function (e) {
    var el = e.submitter || e.target;
    lastPress = Date.now();
    lastSubmitter = el;
    // Before React is ready every form is a native post, a page load: show it now.
    if (!window.wumiHydrated) return busy(el);
    // After, a plain form still loads a page; a React form shows when its request starts.
    setTimeout(function () { if (!e.defaultPrevented) busy(el); }, 0);
  });
  var send = window.fetch;
  window.fetch = function (input, init) {
    var action = false;
    try { action = new Headers(init && init.headers).has("next-action"); } catch (_) {}
    // Only actions the person just asked for; background refreshes stay quiet.
    if (!action || Date.now() - lastPress > 1500) return send.apply(this, arguments);
    busy(lastSubmitter);
    lastSubmitter = null;
    inflight++;
    var request = send.apply(this, arguments);
    request.then(function (r) { return r.headers.get("x-action-redirect"); }, function () { return null; })
      .then(function (redirect) {
        // A redirect clears when the next screen arrives; anything else clears once its result is painted.
        if (--inflight === 0 && !redirect) requestAnimationFrame(function () { requestAnimationFrame(clear); });
      });
    return request;
  };
})();
`;

/** Clears the pending state once the new screen is in place, and tells the script React is ready. */
export function PendingFeedback() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    window.wumiHydrated = true;
    window.wumiPending?.clear();
  }, [pathname, search]);
  return null;
}
