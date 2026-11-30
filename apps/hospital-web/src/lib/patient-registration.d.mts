export declare const CNIC_FORMATS: RegExp[];

export function normalizeCnic(raw: unknown): string | null;
export function normalizePhone(raw: unknown): string | null;
export function normalizeName(s: unknown): string;

export interface RegistrationFields {
  givenName?: string;
  familyName?: string;
  cnic?: string;
  birthDate?: string;
  gender?: string;
  phone?: string;
  email?: string;
}

export function validateRegistration(fields: RegistrationFields): {
  ok: boolean;
  errors: string[];
};
