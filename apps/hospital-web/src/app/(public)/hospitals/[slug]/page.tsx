import type { Metadata } from "next";
import { connection } from "next/server";
import { FacilityPage, facilityMetadata } from "../../find-care/_components/facility-page";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/hospitals/[slug]">): Promise<Metadata> {
  return facilityMetadata((await params).slug);
}

export default async function HospitalProfilePage({ params }: PageProps<"/hospitals/[slug]">) {
  await connection();
  return <FacilityPage slug={(await params).slug} routeKind="hospital" />;
}
