import type { Metadata } from "next";
import { connection } from "next/server";
import { PractitionerPage, practitionerMetadata } from "../../find-care/_components/practitioner-page";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/doctors/[slug]">): Promise<Metadata> {
  return practitionerMetadata((await params).slug);
}

export default async function DoctorProfilePage({ params }: PageProps<"/doctors/[slug]">) {
  await connection();
  return <PractitionerPage slug={(await params).slug} routeKind="doctor" />;
}
