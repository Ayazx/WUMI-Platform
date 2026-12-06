// Deterministic acceptance harness for a future channel adapter. It has no
// transport, credentials, or direct database access.
const channels = new Set(["whatsapp", "chat", "voice"]);
const deliveryRank = { accepted: 0, sent: 1, delivered: 2, read: 3 };

export function createChannelFixture({ now, authorize, book, listAlternatives }) {
  const confirmations = new Map();

  async function applyReply({ sender, channel, tenantId, offer, confirmed }) {
    if (!channels.has(channel) || confirmed !== true) return { kind: "confirmation_required" };
    const expiresAt = Date.parse(offer.expiresAt);
    if (offer.tenantId !== tenantId || !Number.isFinite(expiresAt) || expiresAt <= now()) {
      return { kind: "offer_invalid" };
    }
    const scope = await authorize({ tenantId, sender, channel, patientId: offer.patientId });
    if (
      scope?.allowed !== true ||
      scope.tenantId !== tenantId ||
      scope.patientId !== offer.patientId ||
      scope.contactVersion !== offer.contactVersion
    ) {
      return { kind: "staff_assistance" };
    }

    const key = JSON.stringify([tenantId, offer.command.requestId]);
    const existing = confirmations.get(key);
    if (existing) return existing;
    const result = commit({ scope, offer });
    confirmations.set(key, result);
    return result;
  }

  async function commit({ scope, offer }) {
    try {
      const result = await book({ ...offer.command, tenantId: scope.tenantId, patientId: scope.patientId });
      if (result?.ok === true && result.appointmentId) {
        return { kind: "booked", appointmentId: result.appointmentId };
      }
      if (result?.kind === "conflict") {
        const slots = await listAlternatives({ scope, command: offer.command });
        return { kind: "choose_alternative", slots };
      }
    } catch {
      // A timeout can include a committed operation. Resolve the same request
      // ID against the system of record before reissuing any outbound message.
      return { kind: "reconcile_booking" };
    }
    return { kind: "reconcile_booking" };
  }

  return { applyReply };
}

export function createOutboundFixture({ readPolicy }) {
  const intents = new Map();

  async function send(intent, provider) {
    const key = JSON.stringify([intent.tenantId, intent.intentId]);
    if (intents.has(key)) return intents.get(key);

    const policy = await readPolicy(intent);
    if (intents.has(key)) return intents.get(key);
    if (
      policy?.enabled !== true ||
      policy.optIn !== true ||
      policy.tenantId !== intent.tenantId ||
      policy.contactVersion !== intent.contactVersion ||
      policy.caseVersion !== intent.caseVersion ||
      policy.templateApproved !== true ||
      policy.wabaId !== intent.wabaId ||
      policy.numberId !== intent.numberId
    ) {
      return { kind: "suppressed" };
    }

    const attempt = sendOnce(intent, provider);
    intents.set(key, attempt);
    return attempt;
  }

  async function sendOnce(intent, provider) {
    try {
      const response = await provider.send({
        opaqueRecipient: intent.opaqueRecipient,
        template: intent.template,
        intentId: intent.intentId,
      });
      if (response?.messageId) {
        return { kind: "accepted", messageId: response.messageId };
      }
    } catch {
      return { kind: "reconcile_delivery" };
    }
    return { kind: "reconcile_delivery" };
  }

  return { send };
}

export function applyDeliveryReceipt(delivery, receipt) {
  if (
    delivery.tenantId !== receipt.tenantId ||
    delivery.wabaId !== receipt.wabaId ||
    delivery.numberId !== receipt.numberId ||
    delivery.messageId !== receipt.messageId ||
    !Object.hasOwn(deliveryRank, receipt.state) ||
    deliveryRank[receipt.state] <= deliveryRank[delivery.state]
  ) {
    return delivery;
  }
  return { ...delivery, state: receipt.state };
}
