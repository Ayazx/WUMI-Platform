import type { MetadataRoute } from "next";
import { DIRECTORY_BASE_URL } from "@/lib/public-directory-server";

/** Only the public directory is crawlable; everything signed-in stays out of search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/find-care", "/doctors/", "/dentists/", "/clinics/", "/hospitals/", "/labs/", "/join", "/_next/", "/apple-touch-icon.png"], disallow: "/" },
    sitemap: `${DIRECTORY_BASE_URL}/sitemap.xml`,
  };
}
