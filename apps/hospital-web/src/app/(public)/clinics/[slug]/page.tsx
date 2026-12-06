import type { Metadata } from "next";
import { connection } from "next/server";
import { FacilityPage, facilityMetadata } from "../../find-care/_components/facility-page";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/clinics/[slug]">): Promise<Metadata> {
  return facilityMetadata((await params).slug);
}

export default async function ClinicProfilePage({ params }: PageProps<"/clinics/[slug]">) {
  await connection();
  return <FacilityPage slug={(await params).slug} routeKind="clinic" />;
}
