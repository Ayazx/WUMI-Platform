# Webhook Standards

Doc ID: WUMI-INT-004 · v1.0 · Applies to every inbound provider event.

## 1. Handling order (MUST be this order)

1. **Read the raw body** before JSON parsing (signature covers bytes).
2. **Verify the signature** with the provider's documented algorithm and a
   secret from the platform store. Fail closed: no secret, no processing.
3. **Reject unknown source** (unexpected `phone_number_id`, app id, or tenant).
4. **Deduplicate** by provider event id, stored before processing.
5. **Persist** the event, then acknowledge `2xx` fast (target < 2 s).
6. **Process asynchronously** — a webhook handler must not run a long
   transaction.
7. **Retry-safe**: a redelivered event must be a no-op.
8. **Dead-letter** after N attempts with the raw payload and the error.

## 2. Rules

- **WH-01** Signature verification uses the raw bytes; re-serialising JSON breaks
  it.
- **WH-02** Constant-time comparison for secrets.
- **WH-03** The event id is the idempotency key. Payload equality is not.
- **WH-04** A handler never trusts a field it did not verify: an event may name
  a facility, but the facility is resolved from the provider credential, not
  from the body.
- **WH-05** No PHI in the persisted raw payload beyond what the event needs;
  minimise and encrypt where it is clinical.
- **WH-06** Webhook endpoints are rate-limited and never exposed on the same
  host as the workstation UI without a separate path and auth.
- **WH-07** An unverified request is logged as a security event and dropped.

## 3. Testing

- Replay the same event twice → one domain effect.
- Tamper one byte → rejected.
- Remove the signature header → rejected.
- Unknown provider id → rejected.
- Provider retries after a 500 → processed once.

## 4. Current state

No webhook endpoint exists. This is the acceptance contract for the first one
(WhatsApp, `WHATSAPP-META-API.md` WA-12).
