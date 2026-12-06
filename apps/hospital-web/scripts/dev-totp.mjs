#!/usr/bin/env node
// Dev-only TOTP generator: reads the verified factor secret from the local
// GoTrue table and prints the current 6-digit code. Zero dependencies.
// usage: node scripts/dev-totp.mjs clinic.admin@wumihealth.dev
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";

const email = process.argv[2] ?? "clinic.admin@wumihealth.dev";

const secret = execFileSync(
  "docker",
  [
    "exec",
    "-i",
    process.env.WUMI_TEST_DB_CONTAINER ?? "supabase_db_wumi-health",
    "psql",
    "-U",
    "postgres",
    "-XAtq",
    "-v",
    "ON_ERROR_STOP=1",
    "-v",
    `seed_email=${email}`,
  ],
  {
    encoding: "utf8",
    input: "select secret from auth.mfa_factors where status = 'verified' and user_id = (select id from auth.users where email = :'seed_email') limit 1;\n",
  },
).trim();

if (!secret) throw new Error(`no verified TOTP factor for ${email}`);

const key = base32Decode(secret);

function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of input.toUpperCase().replace(/[\s=-]/g, "")) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error(`invalid base32 character: ${char}`);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

const counter = Buffer.alloc(8);
counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));

const hmac = createHmac("sha1", key).update(counter).digest();
const offset = hmac[hmac.length - 1] & 0x0f;
const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;

process.stdout.write(String(code).padStart(6, "0"));
