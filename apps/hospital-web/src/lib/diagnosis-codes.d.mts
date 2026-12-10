export declare const ICD10_SYSTEM: "http://hl7.org/fhir/sid/icd-10";
export declare const ICD10CM_SYSTEM: "http://hl7.org/fhir/sid/icd-10-cm";
export declare const ICD11_SYSTEM: "http://id.who.int/icd/release/11/mms";

export type DiagnosisCodeRef = { system?: string; code: string; display: string };
export type ParsedDiagnosisValue = { system: string; code: string; display: string };

export declare function diagnosisSystemLabel(system: string): string;
export declare function diagnosisOptionValue(entry: DiagnosisCodeRef): string;
export declare function parseDiagnosisOptionValue(value: unknown): ParsedDiagnosisValue | null;
