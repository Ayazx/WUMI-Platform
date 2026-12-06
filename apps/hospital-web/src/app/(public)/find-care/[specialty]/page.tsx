import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SLUG } from "@/lib/public-directory.mjs";
import { DIRECTORY_BASE_URL } from "@/lib/public-directory-server";
import { loadSpecialties, SearchView } from "../_components/search-view";

export const instant = false;

async function specialtyFor(code: string) {
  if (!SLUG.test(code)) return null;
  return (await loadSpecialties()).find((s) => s.code === code) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/find-care/[specialty]">): Promise<Metadata> {
  const { specialty } = await params;
  const row = await specialtyFor(specialty);
  if (!row) return { robots: { index: false, follow: false } };
  const url = `${DIRECTORY_BASE_URL}/find-care/${row.code}`;
  return {
    title: { absolute: `${row.display}: find and book · Wumi Health` },
    description: `PMDC-checked ${row.display} specialists and clinics on Wumi Health, with open times.`,
    alternates: { canonical: url },
    openGraph: { title: `${row.display} on Wumi Health`, url, siteName: "Wumi Health", type: "website" },
  };
}

/** /find-care/<specialty-code>: a shareable landing for one specialty (the symptom guide links here). */
export default async function FindCareSpecialtyPage({ params, searchParams }: PageProps<"/find-care/[specialty]">) {
  await connection();
  const { specialty } = await params;
  const row = await specialtyFor(specialty);
  if (!row) notFound();
  return <SearchView sp={await searchParams} specialtyCode={row.code} heading={`Find ${row.display} care`} />;
}
