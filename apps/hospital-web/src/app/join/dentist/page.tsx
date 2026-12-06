import type { Metadata } from "next";
import { PractitionerJoinPage } from "../practitioner-page";

export const metadata: Metadata = { title: "Join as a dentist" };

export default function JoinDentistPage() {
  return <PractitionerJoinPage practiceType="dental" />;
}
