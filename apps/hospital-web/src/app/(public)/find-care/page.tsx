import type { Metadata } from "next";
import { connection } from "next/server";
import { DIRECTORY_BASE_URL } from "@/lib/public-directory-server";
import { SearchView } from "./_components/search-view";

export const instant = false;

export const metadata: Metadata = {
  title: { absolute: "Find a doctor, dentist or clinic · Wumi Health" },
  description: "Find PMDC-checked doctors and dentists and licensed clinics in Pakistan, see open times and book.",
  alternates: { canonical: `${DIRECTORY_BASE_URL}/find-care` },
  openGraph: { title: "Find care on Wumi Health", url: `${DIRECTORY_BASE_URL}/find-care`, siteName: "Wumi Health", type: "website" },
};

export default async function FindCarePage({ searchParams }: PageProps<"/find-care">) {
  await connection();
  return <SearchView sp={await searchParams} heading="Find a doctor, dentist or clinic" />;
}
