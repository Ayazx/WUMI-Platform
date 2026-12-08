import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import "./globals.css";
import { RouteThemeSync } from "@/components/brand/route-theme-sync";
import { PENDING_FEEDBACK_SCRIPT, PendingFeedback } from "@/components/brand/pending-feedback";

const geistSans = localFont({
  src: [
    { path: "./fonts/geist-latin-ext.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/geist-latin.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: [
    { path: "./fonts/geist-mono-latin-ext.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/geist-mono-latin.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  // Absolute base for social preview images; without it Next resolves them against localhost.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://app.wumihealth.com"),
  title: { default: "Wumi workstation", template: "%s · Wumi" },
  description: "Clinical workstation for Wumi Health facilities.",
  icons: {
    icon: [
      { url: "/favicon-64.png", sizes: "64x64", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

// The website writes a dark/light cookie shared by its app subdomains. Auth uses
// that exact appearance, while staff and patients can retain their own four-theme choice.
const THEME_INIT_SCRIPT = String.raw`
window.wumiApplyRouteTheme = function () {
  var root = document.documentElement;
  var siteTheme = "dark";
  try {
    var match = document.cookie.match(/(?:^|;\s*)wumi_site_theme=(dark|light)(?:;|$)/);
    if (match) siteTheme = match[1];
  } catch (_) {}
  var wanted = new URLSearchParams(location.search).get("theme");
  if (wanted === "light" || wanted === "dark") {
    siteTheme = wanted;
    try {
      var host = location.hostname;
      var domain = host === "wumihealth.com" || host.endsWith(".wumihealth.com")
        ? "; Domain=.wumihealth.com; Secure" : "";
      document.cookie = "wumi_site_theme=" + siteTheme + "; Path=/; Max-Age=31536000; SameSite=Lax" + domain;
    } catch (_) {}
  }
  var auth = /^\/(login|register|unavailable)(\/|$)/.test(location.pathname);
  if (auth) {
    root.dataset.theme = siteTheme;
    return;
  }
  var saved;
  try { saved = localStorage.getItem("wumi-theme"); } catch (_) {}
  var facility = document.querySelector("[data-facility-default-theme]")?.dataset.facilityDefaultTheme;
  root.dataset.theme = ["dark", "light", "sky", "navy"].includes(saved)
    ? saved : (facility || (siteTheme === "light" ? "sky" : "dark"));
};
window.wumiApplyRouteTheme();
window.addEventListener("pageshow", function (event) {
  if (event.persisted) window.wumiApplyRouteTheme();
});
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: PENDING_FEEDBACK_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-ink">
        <Suspense fallback={null}><RouteThemeSync /></Suspense>
        <Suspense fallback={null}><PendingFeedback /></Suspense>
        {children}
      </body>
    </html>
  );
}
