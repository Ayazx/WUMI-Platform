import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // same-origin, not no-referrer: under no-referrer a browser posts a form with `Origin: null`, and
        // Next refuses every server action submitted before the page's scripts load (a 500).
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
      ] },
      // Wave 13 (T4 request via T5, which owns this file): everything stays noindex except the public
      // care directory, which emits its own robots meta while the public_directory flag is off.
      { source: "/", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      {
        source: "/:path((?!find-care(?:/|$)|doctors/|dentists/|clinics/|hospitals/|labs/|sitemap\\.xml$|robots\\.txt$).*)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }] },
    ];
  },
  async redirects() {
    // Wave 13 T5: the symptom check became the "Find care" navigator; its red-flag list lives on in
    // authz.red_flag_catalog (the four original codes are carried over as approved).
    return [{ source: "/patient/symptom-check", destination: "/patient/find-care", permanent: true }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
