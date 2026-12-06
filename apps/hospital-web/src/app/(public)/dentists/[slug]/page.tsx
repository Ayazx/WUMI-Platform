import type { Metadata } from "next";
import { connection } from "next/server";
import { PractitionerPage, practitionerMetadata } from "../../find-care/_components/practitioner-page";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/dentists/[slug]">): Promise<Metadata> {
  return practitionerMetadata((await params).slug);
}

export default async function DentistProfilePage({ params }: PageProps<"/dentists/[slug]">) {
  await connection();
  return <PractitionerPage slug={(await params).slug} routeKind="dentist" />;
}
