// FHIR v3-ActCode encounter classes the app creates, in the words staff use.
const LABELS: Record<string, string> = {
  AMB: "Outpatient",
  VR: "Telehealth",
  EMER: "Emergency",
  IMP: "Inpatient",
  HH: "Home visit",
};

export const encounterClassLabel = (code: string | null | undefined): string =>
  (code && LABELS[code.toUpperCase()]) || code || "Outpatient";
