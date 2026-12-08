export const dentalStageWorkspaceEnabled =
  () => process.env.WUMI_DENTAL_STAGE_WORKSPACE_ENABLED !== "false";

export const dentalStageButton =
  "rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-sm font-semibold text-ink";

export type DentalStage = {
  id: string;
  patient_id: string;
  organization_id: string;
  organization_name?: string;
  patient_name?: string;
  encounter_id: string;
  tooth: string;
  surface: string;
  service_label: string;
  price: number;
  currency: string;
  decision: string | null;
  decision_id?: string | null;
  completed_at: string | null;
  invoice_id: string | null;
  invoice_voided?: boolean;
  recall_due: string | null;
  recall_owner_id?: string | null;
  recall_completed_at: string | null;
  estimate_can_acknowledge?: boolean;
  estimate_acknowledged_at?: string | null;
};

export function dentalStageNotice(code?: string) {
  switch (code) {
    case "saved":
      return "The treatment plan was saved.";
    case "completed":
      return "The treatment stage was signed as complete.";
    case "recalled":
      return "The follow-up was marked complete.";
    case "approved":
      return "Your approval was recorded for this stage.";
    case "declined":
      return "Your decision to decline was recorded.";
    case "withdrawn":
      return "Your approval was withdrawn for this stage.";
    case "estimate-acknowledged":
      return "You acknowledged the estimate. Your treatment decision is still recorded separately.";
    default:
      return "Wumi could not save that change. Refresh the record and check the current stage before trying again.";
  }
}

const STAGE_DECISIONS: Record<string, string> = {
  pending: "Awaiting the patient's decision", approved: "Approved by the patient",
  declined: "Declined by the patient", withdrawn: "Approval withdrawn by the patient",
};
const PATIENT_DECISIONS: Record<string, string> = {
  pending: "Awaiting your decision", approved: "You approved this stage",
  declined: "You declined this stage", withdrawn: "You withdrew your approval",
};
/** Wording for a stage's state; never shows the stored code. */
export function stageStatusLabel(stage: Pick<DentalStage, "decision" | "completed_at">, reader: "staff" | "patient" = "staff"): string {
  if (stage.completed_at) return reader === "patient" ? "Treatment completed" : "Signed complete";
  const labels = reader === "patient" ? PATIENT_DECISIONS : STAGE_DECISIONS;
  return labels[stage.decision ?? "pending"] ?? labels.pending;
}
