import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const lifetimeMs = 30 * 60_000;
// A shared deployment key keeps pending selections usable across replicas and restarts.
const configured = process.env.WUMI_WORKFLOW_COOKIE_KEY ?? process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY;
const key = configured ? Buffer.from(configured, "base64") : randomBytes(32);
const validKey = [16, 24, 32].includes(key.length);
const algorithm = `aes-${key.length * 8}-gcm` as "aes-256-gcm";
function context(actor: string, facility: string) {
  return Buffer.from(JSON.stringify(["schedule-patient-v1", actor, facility]));
}
export function sealSelection(selector: string, patientId: string, actor: string, facility: string, now = Date.now()): string {
  if (!validKey) throw new Error("Invalid workflow cookie key");
  const nonce = randomBytes(12);
  const cipher = createCipheriv(algorithm, key, nonce);
  cipher.setAAD(context(actor, facility));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ selector, patientId, expires: now + lifetimeMs }), "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}
export function openSelection(value: string | undefined, actor: string, facility: string, now = Date.now()): {selector: string; patientId: string} | null {
  if (!validKey || !value || value.length > 4000) return null;
  try {
    const bytes = Buffer.from(value, "base64url");
    const decipher = createDecipheriv(algorithm, key, bytes.subarray(0, 12));
    decipher.setAAD(context(actor, facility));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const body = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(body);
    if (typeof parsed.selector !== "string" || typeof parsed.patientId !== "string" ||
        !Number.isSafeInteger(parsed.expires) || parsed.expires <= now) return null;
    return { selector: parsed.selector, patientId: parsed.patientId };
  } catch { return null; }
}
