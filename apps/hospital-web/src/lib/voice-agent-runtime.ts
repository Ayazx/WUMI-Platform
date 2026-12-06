import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { createClient } from "@supabase/supabase-js";

type Provider = "meta_calling" | "twilio" | "livekit";
type Direction = "inbound" | "outbound";
type Event = "ringing" | "connected" | "media" | "ended" | "missed" |
  "identity_ambiguous" | "operator_requested" | "transfer_confirmed";
type Booking = "book" | "reschedule" | "cancel";
type Json = Record<string, unknown>;
type Invoke = (name: string, args: Json) => Promise<unknown>;
type CallEvent = {
  provider: Provider; callId: string; caller: string; direction: Direction;
  event: Event; delivery: string; score?: number; intent?: Booking;
};
export type VoiceConfig = {
  facility: string; hashKey: string; bridgeSecret?: string;
  meta?: { secret: string; verify: string; account: string; numberId: string };
  twilio?: { secret: string; account: string; number: string; url: string };
  livekit?: { key: string; secret: string; trunk: string };
};

export const voiceId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const callIdPattern = /^[a-zA-Z0-9_./=+-]{1,256}$/;
const phonePattern = /^\+[1-9][0-9]{7,14}$/;
const apiPath = "/api/integrations/voice/webhook";
const handoffPath = "/api/integrations/voice/handoff";
const bodyLimit = 96 * 1024;

const object = (value: unknown): Json => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Json : {};
const text = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const secret = (value: string | undefined) => value && value.length >= 32 ? value : "";
const positiveId = (value: string | undefined) => value && /^[0-9]{1,32}$/.test(value) ? value : "";
const number = (value: unknown) => {
  const raw = text(value);
  const canonical = /^\d+$/.test(raw) ? `+${raw}` : raw;
  return phonePattern.test(canonical) ? canonical : "";
};
function same(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function hash(value: Buffer | string) {
  return createHash("sha256").update(value).digest("hex");
}
function stableUuid(value: string) {
  const h = hash(value);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function readVoiceConfig(env: NodeJS.ProcessEnv = process.env): VoiceConfig | null {
  if (env.VOICE_AGENT_ENABLED !== "true" || !voiceId.test(env.VOICE_AGENT_FACILITY_ID ?? "")) return null;
  const facility = env.VOICE_AGENT_FACILITY_ID!;
  const hashKey = secret(env.VOICE_CALLER_HASH_KEY);
  if (!hashKey) return null;
  const config: VoiceConfig = { facility, hashKey };
  const metaSecret = secret(env.VOICE_META_APP_SECRET);
  const verify = secret(env.VOICE_META_VERIFY_TOKEN);
  const metaAccount = positiveId(env.VOICE_META_ACCOUNT_ID);
  const numberId = positiveId(env.VOICE_META_NUMBER_ID);
  if (env.VOICE_META_ENTITLED === "true" && metaSecret && verify && metaAccount && numberId) {
    config.meta = { secret: metaSecret, verify, account: metaAccount, numberId };
  }
  const twilioSecret = secret(env.VOICE_TWILIO_AUTH_TOKEN);
  const twilioAccount = env.VOICE_TWILIO_ACCOUNT_SID ?? "";
  const twilioNumber = number(env.VOICE_TWILIO_NUMBER);
  if (env.VOICE_TWILIO_ENTITLED === "true" && twilioSecret && /^AC[0-9a-f]{32}$/i.test(twilioAccount) && twilioNumber) {
    try {
      const url = new URL(env.VOICE_TWILIO_WEBHOOK_URL ?? "");
      if (url.protocol === "https:" && !url.username && !url.password && !url.hash && url.pathname === apiPath &&
        url.search === "?provider=twilio") config.twilio = { secret: twilioSecret, account: twilioAccount, number: twilioNumber, url: url.href };
    } catch {
      // An invalid callback URL leaves the Twilio adapter disabled.
    }
  }
  const livekitSecret = secret(env.VOICE_LIVEKIT_API_SECRET);
  const key = env.VOICE_LIVEKIT_API_KEY ?? "";
  const trunk = env.VOICE_LIVEKIT_TRUNK_ID ?? "";
  if (env.VOICE_LIVEKIT_ENTITLED === "true" && livekitSecret && /^[a-zA-Z0-9_-]{5,128}$/.test(key) && /^ST_[a-zA-Z0-9]+$/.test(trunk)) {
    config.livekit = { key, secret: livekitSecret, trunk };
  }
  const bridgeSecret = secret(env.VOICE_BRIDGE_SIGNING_SECRET);
  const secrets = [hashKey, config.meta?.secret, config.meta?.verify, config.twilio?.secret, config.livekit?.secret, bridgeSecret || undefined]
    .filter((key): key is string => Boolean(key));
  if (new Set(secrets).size !== secrets.length || !(config.meta || config.twilio || config.livekit)) return null;
  if (bridgeSecret) config.bridgeSecret = bridgeSecret;
  return config;
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > bodyLimit) return null;
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.length;
      if (size > bodyLimit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

function signedRaw(raw: Buffer, supplied: string, key: string) {
  return /^sha256=[0-9a-f]{64}$/.test(supplied) &&
    same(supplied, "sha256=" + createHmac("sha256", key).update(raw).digest("hex"));
}

function verifyLivekit(raw: Buffer, authorization: string, inputs: NonNullable<VoiceConfig["livekit"]>, now: number) {
  const token = authorization.replace(/^Bearer /i, "");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !/^[a-zA-Z0-9_-]+$/.test(part))) return false;
  const [headerSegment, payloadSegment, signature] = parts;
  const expected = createHmac("sha256", inputs.secret).update(`${headerSegment}.${payloadSegment}`).digest("base64url");
  if (!same(signature, expected)) return false;
  try {
    const header = object(JSON.parse(Buffer.from(headerSegment, "base64url").toString()));
    const claims = object(JSON.parse(Buffer.from(payloadSegment, "base64url").toString()));
    return header.alg === "HS256" && claims.iss === inputs.key && typeof claims.exp === "number" &&
      Number.isSafeInteger(claims.exp) && claims.exp > now &&
      (claims.nbf === undefined || (Number.isSafeInteger(claims.nbf) && Number(claims.nbf) <= now)) &&
      typeof claims.sha256 === "string" && same(claims.sha256, createHash("sha256").update(raw).digest("base64"));
  } catch {
    return false;
  }
}

function direction(value: unknown): Direction | null {
  return value === "inbound" || value === "outbound" ? value : null;
}

function metaEvents(raw: Buffer, config: NonNullable<VoiceConfig["meta"]>): CallEvent[] {
  const root = object(JSON.parse(raw.toString()));
  if (root.object !== "whatsapp_business_account") return [];
  const events: CallEvent[] = [];
  for (const entry of list(root.entry).map(object)) {
    if (entry.id !== config.account) continue;
    for (const change of list(entry.changes).map(object)) {
      const value = object(change.value);
      const metadata = object(value.metadata);
      if (change.field !== "calls" || metadata.phone_number_id !== config.numberId) continue;
      for (const row of list(value.calls).map(object)) {
        const callId = text(row.id);
        const leg = row.direction === "BUSINESS_INITIATED" ? "outbound" : row.direction === "USER_INITIATED" ? "inbound" : null;
        const caller = number(leg === "outbound" ? row.to : row.from);
        const type = text(row.event).toLowerCase();
        const status = text(row.status).toLowerCase();
        const event = type === "connect" ? (leg === "outbound" ? "connected" : "ringing") :
          type === "terminate" ? (["failed","rejected","no_answer","busy"].includes(status) ? "missed" : "ended") : null;
        if (leg && event && caller && callIdPattern.test(callId)) {
          events.push({ provider: "meta_calling", callId, caller, direction: leg, event,
            delivery: [callId, type, status, row.timestamp ?? ""].join(":") });
        }
      }
      for (const row of list(value.statuses).map(object)) {
        const callId = text(row.id);
        const caller = number(row.recipient_id ?? row.to);
        const status = text(row.status).toLowerCase();
        const event = status === "accepted" ? "connected" : ["failed","rejected","no_answer","busy"].includes(status) ? "missed" : null;
        if (event && caller && callIdPattern.test(callId)) {
          events.push({ provider: "meta_calling", callId, caller, direction: "outbound", event,
            delivery: [callId, status, row.timestamp ?? ""].join(":") });
        }
      }
    }
  }
  return events;
}

function twilioEvent(raw: Buffer, request: Request, config: NonNullable<VoiceConfig["twilio"]>): CallEvent[] | null {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") return null;
  const form = new URLSearchParams(raw.toString());
  const keys = [...new Set(form.keys())].sort();
  // Native Twilio voice callbacks use single-value form fields.
  if (keys.some(key => form.getAll(key).length !== 1)) return null;
  const canonical = config.url + keys.map(key => key + form.get(key)).join("");
  const expected = createHmac("sha1", config.secret).update(canonical).digest("base64");
  if (!same(request.headers.get("x-twilio-signature") ?? "", expected)) return null;
  const callId = form.get("CallSid") ?? "";
  const leg = form.get("Direction") === "inbound" ? "inbound" :
    /^outbound-(api|dial)$/.test(form.get("Direction") ?? "") ? "outbound" : null;
  const caller = number(form.get(leg === "outbound" ? "To" : "From"));
  const business = number(form.get(leg === "outbound" ? "From" : "To"));
  if (form.get("AccountSid") !== config.account || business !== config.number ||
    !caller || !leg || !/^CA[0-9a-f]{32}$/i.test(callId)) return [];
  const status = form.get("CallStatus");
  const event = status === "in-progress" ? "connected" : status === "completed" ? "ended" :
    status === "ringing" || status === "initiated" || status === "queued" ? "ringing" :
      ["no-answer","busy","failed","canceled"].includes(status ?? "") ? "missed" : null;
  return event ? [{ provider: "twilio", callId, caller, direction: leg, event,
    delivery: [callId, status, form.get("SequenceNumber") ?? ""].join(":") }] : [];
}

function livekitEvents(raw: Buffer, config: NonNullable<VoiceConfig["livekit"]>): CallEvent[] {
  const row = object(JSON.parse(raw.toString()));
  const participant = object(row.participant);
  const attr = object(participant.attributes);
  const callId = text(attr["sip.callID"]);
  const trunk = attr["sip.trunkID"];
  const caller = number(attr["sip.phoneNumber"]);
  if (trunk !== config.trunk || !callIdPattern.test(callId) || !text(row.id)) return [];
  // A dispatched inbound SIP participant uses a trunk rule. Outbound legs are
  // explicitly marked by the operator-owned SIP bridge when it creates them.
  const leg = direction(attr["wumi.direction"]) ?? (text(attr["sip.ruleID"]) ? "inbound" : null);
  const event = row.event === "participant_joined" ? "connected" : row.event === "participant_left" ? "ended" : null;
  return event && leg ? [{ provider: "livekit", callId, caller, direction: leg, event, delivery: text(row.id) }] : [];
}

export function classifyBooking(utterance: string): Booking | undefined {
  const actions: Booking[] = [];
  if (/\b(?:reschedule|move|change)\b[^.!?]{0,35}\b(?:appointment|booking)\b/i.test(utterance)) actions.push("reschedule");
  if (/\bcancel\b[^.!?]{0,30}\b(?:appointment|booking)\b/i.test(utterance)) actions.push("cancel");
  if (/\b(?:book|schedule|make)\b[^.!?]{0,35}\b(?:an? )?appointment\b/i.test(utterance)) actions.push("book");
  return actions.length === 1 ? actions[0] : undefined;
}

export function voiceState(event: Event, options: { blackout?: boolean; score?: number; intent?: Booking }) {
  if (options.blackout) return { status: "blackout_queued", reason: "after_hours_blackout", mayDisclose: false };
  if (event === "media" && (options.score === undefined || options.score < 0.55)) {
    return { status: "disambiguating", reason: "poor_audio", mayDisclose: false };
  }
  if (event === "missed") return { status: "missed", reason: "missed_call", mayDisclose: false };
  return { status: event === "ringing" ? "ringing" : "disambiguating",
    reason: event === "identity_ambiguous" || options.intent ? "unverified_caller" :
      event === "operator_requested" ? "lost_handoff" : null, mayDisclose: false };
}

export function evaluateBlackout(policy: unknown, when: Date): boolean {
  const rules = object(policy);
  if (policy === null || typeof policy !== "object" || Array.isArray(policy)) return true;
  if (!Object.keys(rules).length) return false;
  if (typeof rules.timezone !== "string" || !Array.isArray(rules.windows) || !rules.windows.length || rules.windows.length > 32) return true;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: rules.timezone, weekday: "short",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(when);
    const value = (type: string) => parts.find(part => part.type === type)?.value ?? "";
    const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(value("weekday")) + 1;
    const previous = (weekday + 5) % 7 + 1;
    const current = value("hour") + ":" + value("minute");
    let blocked = false;
    for (const entry of rules.windows) {
      const rule = object(entry);
      const days = list(rule.days);
      const start = text(rule.start);
      const end = text(rule.end);
      const time = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
      if (days.length < 1 || days.length > 7 || days.some(day => !Number.isInteger(day) || Number(day) < 1 || Number(day) > 7)
        || !time.test(start) || !time.test(end) || start === end) return true;
      blocked ||= start < end ? days.includes(weekday) && current >= start && current < end :
        (days.includes(weekday) && current >= start) || (days.includes(previous) && current < end);
    }
    return blocked;
  } catch {
    return true;
  }
}

function bridgeEvent(raw: Buffer, request: Request, config: VoiceConfig, now: number, handoffOnly: boolean): CallEvent[] | null {
  const timestamp = request.headers.get("x-wumi-voice-timestamp") ?? "";
  const supplied = request.headers.get("x-wumi-voice-signature") ?? "";
  const canonical = Buffer.concat([Buffer.from(timestamp + "." + (handoffOnly ? "handoff" : "webhook") + "."), raw]);
  if (!config.bridgeSecret || !/^\d{10}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 300 ||
    !signedRaw(canonical, supplied, config.bridgeSecret)) return null;
  const row = object(JSON.parse(raw.toString()));
  if (row.facility !== config.facility || !(row.provider === "twilio" && config.twilio ||
    row.provider === "meta_calling" && config.meta || row.provider === "livekit" && config.livekit)) return null;
  const expectedEvents: readonly unknown[] = handoffOnly ? ["missed", "identity_ambiguous", "operator_requested", "transfer_confirmed"] :
    ["ringing", "connected", "media", "ended", "missed"];
  const leg = direction(row.direction);
  const callId = text(row.callId);
  const caller = number(row.caller);
  const delivery = text(row.id);
  if (!expectedEvents.includes(row.event) || !leg || !callIdPattern.test(callId) || !voiceId.test(delivery)
    || (row.caller !== undefined && !caller) || (row.provider !== "livekit" && !caller)) return null;
  const event = row.event as Event;
  const scores = [row.audioQuality, row.asrConfidence].filter(sample => sample !== undefined);
  if (scores.some(sample => typeof sample !== "number" || !Number.isFinite(sample) || sample < 0 || sample > 1)) return null;
  if (row.transcript !== undefined && (typeof row.transcript !== "string" || row.transcript.length > 4000 || event !== "media")) return null;
  const score = event === "media" && scores.length ? Math.min(...scores as number[]) : undefined;
  return [{ provider: row.provider as Provider, callId, caller, direction: leg, event, delivery,
    score, intent: score !== undefined && score >= 0.55 ? classifyBooking(text(row.transcript)) : undefined }];
}

function response(status: number, data?: Json) {
  const headers = { "cache-control": "no-store" };
  return data ? Response.json(data, { status, headers }) : new Response(null, { status, headers });
}

export function createVoiceHandlers(config: VoiceConfig, invoke: Invoke, now: () => number = () => Math.floor(Date.now() / 1000)) {
  return {
    challenge(request: Request) {
      const query = new URL(request.url).searchParams;
      const challenge = query.get("hub.challenge") ?? "";
      if (!config.meta || query.get("provider") !== "meta_calling" || query.get("hub.mode") !== "subscribe" ||
        !same(query.get("hub.verify_token") ?? "", config.meta.verify) || !/^\d{1,32}$/.test(challenge)) return response(403);
      return new Response(challenge, { headers: { "cache-control": "no-store", "content-type": "text/plain" } });
    },
    async ingest(request: Request, handoffOnly = false) {
      const provider = new URL(request.url).searchParams.get("provider");
      if (handoffOnly && provider !== "bridge") return response(404);
      if (!(provider === "meta_calling" && config.meta || provider === "twilio" && config.twilio ||
        provider === "livekit" && config.livekit || provider === "bridge" && config.bridgeSecret)) return response(404);
      let events: CallEvent[] | null = null;
      try {
        const raw = await readBody(request);
        if (!raw) return response(413);
        if (provider === "meta_calling" && config.meta && signedRaw(raw, request.headers.get("x-hub-signature-256") ?? "", config.meta.secret)) {
          events = metaEvents(raw, config.meta);
        } else if (provider === "twilio" && config.twilio) {
          events = twilioEvent(raw, request, config.twilio);
        } else if (provider === "livekit" && config.livekit && verifyLivekit(raw, request.headers.get("authorization") ?? "", config.livekit, now())) {
          events = livekitEvents(raw, config.livekit);
        } else if (provider === "bridge") {
          events = bridgeEvent(raw, request, config, now(), handoffOnly);
        }
      } catch {
        return response(400);
      }
      if (!events) return response(401);
      if (!events.length) return response(204);
      if (events.length > 64) return response(413);
      try {
        const results = [];
        for (const event of events) {
          const callerHash = createHmac("sha256", config.hashKey)
            .update(`${config.facility}:${event.caller || "withheld:" + event.callId}`).digest("hex");
          const state = voiceState(event.event, { score: event.score, intent: event.intent });
          const result = object(await invoke("api_record_voice_call_event", {
            p_facility_id: config.facility, p_provider: event.provider, p_call_id: event.callId,
            p_caller_hash: callerHash, p_direction: event.direction, p_event: event.event,
            p_score: event.score ?? null, p_intent: state.reason === "poor_audio" ? null : event.intent ?? null,
            p_callback: event.caller || null, p_request_id: stableUuid(`${provider}:${event.provider}:${event.delivery}`),
          }));
          if (result.code === "voice_channel_disabled") return response(409, { code: "voice_channel_disabled" });
          if (result.ok !== true || typeof result.id !== "string") return response(503);
          results.push({ id: result.id, status: result.status, handoffId: result.handoff_id,
            replayed: result.replayed === true, mayDisclose: false });
        }
        return response(200, { events: results });
      } catch {
        return response(503);
      }
    },
  };
}

export function resolveVoiceHandlers() {
  const config = readVoiceConfig();
  const url = process.env.VOICE_DATABASE_URL;
  const key = process.env.VOICE_DATABASE_KEY;
  if (!config || !url || !key) return null;
  let database: URL;
  try {
    database = new URL(url);
  } catch {
    return null;
  }
  const loopback = database.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(database.hostname);
  if ((!loopback && database.protocol !== "https:") || database.username || database.password ||
    database.pathname !== "/" || database.search || database.hash) return null;
  const db = createClient(database.origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, {
      ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    }) },
  });
  return createVoiceHandlers(config, async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new Error("voice persistence unavailable");
    return data;
  });
}

// Run behind the dedicated voice ingress's TLS proxy. Only the signed provider
// routes are served here. The workstation's browser-session middleware stays intact.
export function createVoiceIngress(handlers: ReturnType<typeof createVoiceHandlers>) {
  return createServer({ requestTimeout: 10_000, headersTimeout: 5_000, maxHeaderSize: 8192 }, async (incoming, outgoing) => {
    function empty(status: number) {
      outgoing.writeHead(status, { "cache-control": "no-store" }).end();
    }
    try {
      const target = incoming.url ?? "";
      if (!target.startsWith("/") || target.startsWith("//")) return empty(404);
      const url = new URL(target, "http://localhost");
      if (url.pathname !== apiPath && url.pathname !== handoffPath) return empty(404);
      const method = incoming.method ?? "";
      if (method !== "POST" && !(method === "GET" && url.pathname === apiPath)) return empty(405);
      if (Number(incoming.headers["content-length"]) > bodyLimit) return empty(413);
      const headers = new Headers();
      for (let index = 0; index < incoming.rawHeaders.length; index += 2) {
        headers.append(incoming.rawHeaders[index], incoming.rawHeaders[index + 1]);
      }
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of incoming) {
        length += chunk.length;
        if (length > bodyLimit) return empty(413);
        chunks.push(chunk);
      }
      const request = new Request(url, {
        method, headers, body: method === "POST" ? new Uint8Array(Buffer.concat(chunks, length)) : undefined,
      });
      const result = method === "GET" ? handlers.challenge(request) : await handlers.ingest(request, url.pathname === handoffPath);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      if (!outgoing.headersSent) empty(503);
      else outgoing.end();
    }
  });
}

export function startVoiceIngress(port: number) {
  const handlers = resolveVoiceHandlers();
  if (!handlers || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Voice ingress is disabled or incomplete");
  return createVoiceIngress(handlers).listen(port, "127.0.0.1");
}
