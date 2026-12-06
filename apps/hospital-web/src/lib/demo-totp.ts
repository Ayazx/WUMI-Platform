import { createHmac } from "node:crypto";

const TOTP_PERIOD_SECONDS = 30;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Deterministic TOTP base32 secrets matching `wumi-health/supabase/seed.sql`
 * for the strictly allowlisted `@wumihealth.dev` demo staff personas.
 * Never used unless `isDemoTotpEnabled()` returns true.
 */
const DEFAULT_DEMO_TOTP_SECRETS: Readonly<Record<string, string>> = {
  "doctor@wumihealth.dev": "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  "nurse@wumihealth.dev": "KRSXG5CTMVRXEZLUKRSXG5CTMVRXEZLU",
  "clinic.admin@wumihealth.dev": "MFRGGZDFMZTWQ2LKMFRGGZDFMZTWQ2LK",
  "hospital.admin@wumihealth.dev": "NBSWY3DPEB3W64TMMQNBSWY3DPEB3W64",
  "superadmin@wumihealth.dev": "ONSWG4TFOQXC2LTPONSWG4TFOQXC2LTP",
  "lab.tech@wumihealth.dev": "PFSXG5DJNZSXG5DJNZSXG5DJNZSXG5DJ",
  "pharmacist@wumihealth.dev": "QFSXG5DJNZSXG5DJNZSXG5DJNZSXG5DJ",
};

const DENTAL_DEMO_TOTP_SECRETS: Readonly<Record<string, string>> = {
  "dentist@wumihealth.dev": "KZ4R4CHJY2SY6EJYGT34WYOX65XO75K5",
  "dental.reception@wumihealth.dev": "LH6WHBZXRS6YKBFJVV3XAQ3ZW6KVXRVG",
  "dental.admin@wumihealth.dev": "NCCRQPHYV6SEWK57QECNSLKAYX74JY7F",
};

export type DemoTotpResult = {
  email: string;
  code: string;
  secondsRemaining: number;
  period: number;
};

/**
 * Demo assistance is available only when explicitly enabled for a seeded deployment.
 */
export function isDemoTotpEnabled(): boolean {
  return process.env.WUMI_DEMO_MODE === "true";
}

export function isDentalDemoEnabled(): boolean {
  return isDemoTotpEnabled() && process.env.WUMI_DENTAL_DEMO_MODE !== "false"
    && process.env.WUMI_DENTAL_STAGE_WORKSPACE_ENABLED !== "false";
}

function resolveSecretMap(): Record<string, string> {
  const merged: Record<string, string> = {
    ...DEFAULT_DEMO_TOTP_SECRETS,
    ...(isDentalDemoEnabled() ? DENTAL_DEMO_TOTP_SECRETS : {}),
  };
  const rawOverride = process.env.WUMI_DEMO_TOTP_SECRETS_JSON;
  if (!rawOverride) return merged;

  try {
    const parsed: unknown = JSON.parse(rawOverride);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const normalizedEmail = key.trim().toLowerCase();
        if (
          Object.hasOwn(merged, normalizedEmail) &&
          typeof value === "string" &&
          value.trim().length > 0
        ) {
          merged[normalizedEmail] = value.trim();
        }
      }
    }
  } catch {
    // Ignore malformed override JSON and fall back to seeded dev secrets.
  }

  return merged;
}

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = "";
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) {
      throw new Error("invalid_base32_secret");
    }
    bits += index.toString(2).padStart(5, "0");
  }

  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

/**
 * Pure RFC-6238 SHA-1 6-digit TOTP computation using Node's built-in `node:crypto`.
 */
export function computeTotpCode(secretBase32: string, nowMs: number = Date.now()): string {
  const key = decodeBase32(secretBase32);
  const counter = Buffer.alloc(8);
  const timeStep = Math.floor(nowMs / (TOTP_PERIOD_SECONDS * 1000));
  counter.writeBigUInt64BE(BigInt(timeStep));

  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  const otp = binary % 1_000_000;
  return String(otp).padStart(6, "0");
}

/**
 * Returns the current live TOTP code and remaining window seconds for an
 * allowlisted `@wumihealth.dev` demo staff user, or `null` when disabled or
 * when the email is not an allowlisted demo account.
 */
export function getDemoTotpForEmail(
  email: string | null | undefined,
  nowMs: number = Date.now(),
): DemoTotpResult | null {
  if (!isDemoTotpEnabled()) return null;
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return null;

  const secretMap = resolveSecretMap();
  const secret = Object.hasOwn(secretMap, normalized) ? secretMap[normalized] : null;
  if (!secret) return null;

  try {
    const code = computeTotpCode(secret, nowMs);
    const elapsedInWindow = Math.floor(nowMs / 1000) % TOTP_PERIOD_SECONDS;
    const secondsRemaining = TOTP_PERIOD_SECONDS - elapsedInWindow;

    return {
      email: normalized,
      code,
      secondsRemaining,
      period: TOTP_PERIOD_SECONDS,
    };
  } catch {
    return null;
  }
}
