import type { Metadata } from "next";
import { PractitionerJoinPage } from "../practitioner-page";

export const metadata: Metadata = { title: "Join as a doctor" };

export default function JoinDoctorPage() {
  return <PractitionerJoinPage practiceType="medical" />;
}
