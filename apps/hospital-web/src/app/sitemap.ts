import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listingPath } from "@/lib/public-directory.mjs";
import { callPublicDirectory, DIRECTORY_BASE_URL } from "@/lib/public-directory-server";

type Row = { kind: string; slug: string; updated_at: string };

/** Published listings only (what the public RPCs would serve). Flag off: just the search page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const res = await callPublicDirectory<{ items: Row[] }>("api_public_directory_sitemap", {});
  if (!res.data) return [];
  return [
    { url: `${DIRECTORY_BASE_URL}/find-care`, changeFrequency: "daily" },
    ...res.data.items.flatMap((r) => {
      const path = listingPath(r.kind, r.slug);
      return path ? [{ url: DIRECTORY_BASE_URL + path, lastModified: r.updated_at, changeFrequency: "weekly" as const }] : [];
    }),
  ];
}
