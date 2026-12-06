import { createHmac, timingSafeEqual } from "node:crypto";

export type WhatsAppSettings = {
  accountId: string;
  numberId: string;
  graphVersion: string;
  template: string;
  language: string;
  accessToken: string;
  appSecret: string;
  webhookToken: string;
  workerToken: string;
  portalOrigin?: string;
};

type ProviderResult = { id: string | null; state: "accepted" | "failed" | "unknown" };
type Json = Record<string, unknown>;
type Invoke = (name: string, args: Json) => Promise<unknown>;

const providerId = /^[a-zA-Z0-9._=+/-]{1,256}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const number = /^[1-9][0-9]{7,14}$/;
const maxBody = 128 * 1024;

function object(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Json : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function response(status: number, body?: string) {
  return new Response(body, { status, headers: { "cache-control": "no-store" } });
}

function equal(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function signed(body: Buffer, claimed: string, secret: string): boolean {
  return /^sha256=[0-9a-f]{64}$/i.test(claimed) &&
    equal(createHmac("sha256", secret).update(body).digest("hex"), claimed.slice(7).toLowerCase());
}

async function boundedBody(request: Request) {
  const length = request.headers.get("content-length");
  if (length && Number(length) > maxBody) return null;
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.length;
      if (total > maxBody) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export function readWhatsAppSettings(env: NodeJS.ProcessEnv = process.env): WhatsAppSettings | null {
  if (env.WUMI_DENTAL_WHATSAPP_ENABLED !== "1") return null;
  const accountId = env.WUMI_WHATSAPP_ACCOUNT_ID ?? "";
  const numberId = env.WUMI_WHATSAPP_NUMBER_ID ?? "";
  const graphVersion = env.WUMI_WHATSAPP_GRAPH_VERSION ?? "";
  const template = env.WUMI_WHATSAPP_REMINDER_TEMPLATE ?? "";
  const language = env.WUMI_WHATSAPP_REMINDER_LANGUAGE ?? "";
  const accessToken = env.WUMI_WHATSAPP_ACCESS_TOKEN ?? "";
  const appSecret = env.WUMI_WHATSAPP_APP_SECRET ?? "";
  const webhookToken = env.WUMI_WHATSAPP_WEBHOOK_TOKEN ?? "";
  const workerToken = env.WUMI_WHATSAPP_WORKER_TOKEN ?? "";
  if (
    !/^[0-9]{1,32}$/.test(accountId) || !/^[0-9]{1,32}$/.test(numberId) ||
    !/^v[1-9][0-9]*\.[0-9]+$/.test(graphVersion) || !/^[a-z0-9_]{1,128}$/.test(template) ||
    !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language) || !accessToken ||
    appSecret.length < 32 || workerToken.length < 32 || webhookToken.length < 32 ||
    new Set([accessToken, appSecret, webhookToken, workerToken]).size !== 4
  ) return null;
  let portalOrigin: string | undefined;
  if (env.WUMI_WHATSAPP_PATIENT_PORTAL_ORIGIN) {
    try {
      const url = new URL(env.WUMI_WHATSAPP_PATIENT_PORTAL_ORIGIN);
      if (url.protocol === "https:" && !url.username && !url.password &&
          url.pathname === "/" && !url.search && !url.hash) portalOrigin = url.origin;
    } catch {
      // The optional portal replies stay disabled with invalid configuration.
    }
  }
  return { accountId, numberId, graphVersion, template, language, accessToken, appSecret, webhookToken, workerToken, portalOrigin };
}

async function sendReminder(config: WhatsAppSettings, recipient: string, id: string, send: typeof fetch): Promise<ProviderResult> {
  try {
    const result = await send(`https://graph.facebook.com/${config.graphVersion}/${config.numberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${config.accessToken}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(8_000),
      redirect: "error",
      cache: "no-store",
      body: JSON.stringify({
        messaging_product: "whatsapp", type: "template", to: recipient,
        biz_opaque_callback_data: id,
        template: {
          name: config.template, language: { code: config.language },
          components: [{
            type: "button", sub_type: "quick_reply", index: "0",
            parameters: [{ type: "payload", payload: "wumi_callback" }],
          }],
        },
      }),
    });
    if (!result.ok) {
      return { id: null, state: [400, 401, 403, 404].includes(result.status) ? "failed" : "unknown" };
    }
    const payload = object(await result.json());
    const messageId = string(object(array(payload.messages)[0]).id);
    return providerId.test(messageId) ? { id: messageId, state: "accepted" } : { id: null, state: "unknown" };
  } catch {
    return { id: null, state: "unknown" };
  }
}

const patientPaths = {
  appointments: "/patient/appointments",
  reports: "/patient/reports",
  medicines: "/patient/medications",
  bills: "/patient/billing",
  profile: "/patient/profile",
  sharing: "/patient/consents",
  family: "/patient/family",
  support: "/patient/messages",
} as const;

function portalReply(origin: string, facility: string, command: string) {
  if (command === "menu") {
    return `Wumi patient services
Book, move or cancel a visit: ${origin}/patient/appointments/self-service/${facility}/book
Reply APPOINTMENTS, REPORTS, MEDICINES, BILLS, PROFILE, SHARING, FAMILY or SUPPORT for a secure link.`;
  }
  if (command === "book" || command === "move" || command === "cancel") {
    return `Sign in to manage your visit: ${origin}/patient/appointments/self-service/${facility}/${command}`;
  }
  if (Object.hasOwn(patientPaths, command)) {
    return `Open Wumi and sign in: ${origin}${patientPaths[command as keyof typeof patientPaths]}`;
  }
  return null;
}

async function sendPortalReply(config: WhatsAppSettings, recipient: string, body: string, send: typeof fetch) {
  try {
    await send(`https://graph.facebook.com/${config.graphVersion}/${config.numberId}/messages`, {
      method: "POST", signal: AbortSignal.timeout(3_500), cache: "no-store", redirect: "error",
      headers: { authorization: `Bearer ${config.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", type: "text", to: recipient, text: { body, preview_url: false } }),
    });
  } catch {
    // A retry could duplicate an already-accepted reply.
  }
}

export function createWhatsAppHandlers(config: WhatsAppSettings, rpc: Invoke, send: typeof fetch = fetch) {
  const connection = { p_account_id: config.accountId, p_number_id: config.numberId };

  function challenge(request: Request) {
    const query = new URL(request.url).searchParams;
    const value = query.get("hub.challenge") ?? "";
    return query.get("hub.mode") === "subscribe" && /^\d{1,64}$/.test(value) &&
      equal(query.get("hub.verify_token") ?? "", config.webhookToken)
      ? response(200, value)
      : response(403);
  }

  async function receive(request: Request) {
    const body = await boundedBody(request).catch(() => null);
    if (body === null) return response(413);
    if (!signed(body, request.headers.get("x-hub-signature-256") ?? "", config.appSecret)) return response(403);
    let event: Json;
    try {
      event = object(JSON.parse(body.toString("utf8")));
    } catch {
      return response(400);
    }
    if (event.object !== "whatsapp_business_account") return response(200);
    try {
      for (const rawEntry of array(event.entry)) {
        const entry = object(rawEntry);
        if (entry.id !== config.accountId) continue;
        for (const rawChange of array(entry.changes)) {
          const change = object(rawChange);
          const value = object(change.value);
          if (change.field !== "messages" || object(value.metadata).phone_number_id !== config.numberId) continue;
          for (const rawStatus of array(value.statuses)) {
            const status = object(rawStatus);
            const id = string(status.id);
            const callbackId = string(status.biz_opaque_callback_data);
            const state = string(status.status);
            if (!providerId.test(id) || !["sent", "delivered", "read", "failed"].includes(state)) continue;
            await rpc("worker_record_dental_whatsapp", {
              ...connection, p_intent_id: uuid.test(callbackId) ? callbackId : null, p_provider_id: id, p_state: state,
            });
          }

          for (const rawMessage of array(value.messages)) {
            const message = object(rawMessage);
            const eventId = string(message.id);
            const sender = string(message.from);
            const context = string(object(message.context).id);
            if (!providerId.test(eventId) || !number.test(sender)) continue;
            const stop = message.type === "text" && string(object(message.text).body).trim().toUpperCase() === "STOP";
            const callback = message.type === "button" &&
              object(message.button).payload === "wumi_callback" && providerId.test(context);
            if (stop || callback) {
              await rpc("worker_dental_whatsapp_reply", {
                ...connection, p_event_id: eventId, p_provider_id: callback ? context : null, p_sender: sender,
                p_intent: stop ? "stop" : "callback",
              });
            } else if (config.portalOrigin && message.type === "text") {
              const command = string(object(message.text).body).trim().toLowerCase();
              if (!portalReply(config.portalOrigin, "facility", command)) continue;
              // Keep an inbound free-form response inside Meta's service window.
              if (typeof message.timestamp !== "string" || !/^\d{10}$/.test(message.timestamp)) continue;
              const sentAt = Number(message.timestamp) * 1_000;
              if (sentAt > Date.now() + 60_000 || sentAt <= Date.now() - 24 * 60 * 60 * 1_000) continue;
              const facility = string(await rpc("worker_claim_whatsapp_portal_reply", {
                ...connection, p_event_id: eventId,
                p_sender_key: createHmac("sha256", config.appSecret).update(sender).digest("hex"),
              }));
              if (!uuid.test(facility)) continue;
              const reply = portalReply(config.portalOrigin, facility, command);
              if (reply) await sendPortalReply(config, sender, reply, send);
            }
          }
        }
      }
    } catch {
      return response(503);
    }
    return response(200);
  }

  async function dispatch(request: Request) {
    if (!equal(request.headers.get("authorization") ?? "", `Bearer ${config.workerToken}`)) return response(403);
    try {
      const claim = object(await rpc("worker_claim_dental_whatsapp", connection));
      const id = string(claim.intent_id);
      const recipient = string(claim.recipient);
      if (!id) return response(204);
      if (!uuid.test(id) || !number.test(recipient)) return response(503);
      const result = await sendReminder(config, recipient, id, send);
      if (await rpc("worker_record_dental_whatsapp", {
        ...connection, p_intent_id: id, p_provider_id: result.id, p_state: result.state,
      }) !== true) return response(503);
      return response(202);
    } catch {
      return response(503);
    }
  }

  return { challenge, receive, dispatch };
}
