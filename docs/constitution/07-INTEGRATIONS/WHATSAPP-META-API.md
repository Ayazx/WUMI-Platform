# WhatsApp Business Cloud API

Doc ID: WUMI-INT-002 · v1.0 · Status: specification only. No Meta app, no
verified business, no registered number, no code.

Verified 2026-11-08 from the official Meta developer docs ("messages webhook
reference", developers.facebook.com/docs/whatsapp/cloud-api). Anything not
stated there is marked `[UNVERIFIED]`.

## 1. Webhook payload (verified shape)

```
object: "whatsapp_business_account"
entry[]:
  id: <WABA_ID>
  changes[]:
    field: "messages"
    value:
      messaging_product: "whatsapp"
      metadata: { display_phone_number, phone_number_id }
      contacts[]: { profile.name, wa_id, user_id }
      messages[]  (inbound)  OR  statuses[]  (outbound)
```

Inbound message fields: `from`, `from_user_id`, `id` (`wamid.…`), `timestamp`,
`type`, and a type-specific body (e.g. `text.body`).

Outbound status fields: `id` (the wamid to correlate), `status`
(`sent` | `delivered` | `read` | failed), `timestamp`, `recipient_id`,
`recipient_user_id`, `conversation`, `pricing { billable, pricing_model,
category }`. One outgoing message produces **up to three** status webhooks.

## 2. The identity fact that changes the design

Meta now identifies users by a **business-scoped user ID (BSUID)**:
`contacts.user_id` / `messages.from_user_id`. A user with a username may have
**no phone number at all** in the payload.

- **WA-09** The canonical key is the BSUID. Phone number is an optional
  attribute, never the primary key.
- **WA-10** An integration that keys on `from` (phone) will silently fail for
  users without a number.
- **WA-11** Mapping BSUID → Wumi patient requires a verified link (a claim code
  sent to the patient, or a staff confirmation). A phone number alone is not
  identity (`PATIENT-IDENTITY.md` ID-01…ID-07).

## 3. Errors (three places, verified)

| Location | Meaning |
|---|---|
| `entry.changes.value.errors` | system/app/account-level failure |
| `messages[].errors` with `type: "unsupported"` | inbound message we cannot process |
| `statuses[].errors` | outbound send failed; correlate by `statuses.id` |

## 4. Security requirements

- **WA-12** Verify the webhook signature on the raw body before parsing. The
  algorithm and header name are `[UNVERIFIED — confirm in the official webhook
  security reference]`; do not implement from memory.
- **WA-13** Webhook verification handshake must compare a configured token in
  constant time and echo only the challenge value.
- **WA-14** Replay protection: store `messages[].id` / `statuses[].id` and drop
  duplicates. Meta retries.
- **WA-15** Rate-limit the endpoint per WABA and reject unknown `phone_number_id`.
- **WA-16** Access tokens are system-user credentials stored in the platform
  secret store, never in the app or repo (S-08).

## 5. Messaging rules (business)

- **WA-01** Opt-in recorded before the first outbound message, with timestamp
  and source; opt-out honoured permanently.
- **WA-02** Outside a customer-service window, only approved templates.
  Approval state is stored, not assumed.
- **WA-03** An appointment is confirmed only after the scheduling RPC succeeds.
- **WA-04** No PHI in a template: no diagnosis, result value, or medication name.
- **WA-06** Any message the bot cannot classify, and any request for a person,
  escalates to staff with the thread attached.

## 6. Appointment orchestration

State lives in Wumi, never in the chat. The chat is a view.

```
reminder due → send template (idempotency: appointment_id + template + due_at)
patient replies "1" (confirm) → map to action → api_confirm_appointment
                             → only then send "confirmed"
patient replies "2" (reschedule) → offer next 3 free slots → book on choice
patient replies "stop" → record opt-out → send nothing further
```

- **WA-17** Every outbound message stores: wamid, template id, appointment id,
  status, failure reason.
- **WA-18** A reminder job is idempotent: re-running it must not send twice.
- **WA-19** Delivery status is read from `statuses`, never inferred from a 200.
- **WA-20** A failed send is surfaced to reception, not silently dropped.

## 7. Blockers

| Blocker | Owner | Effect |
|---|---|---|
| Meta business verification | founder | no WABA |
| Phone number registration | founder | no sending |
| Template approvals | founder | no proactive messaging |
| Webhook security reference | engineering | WA-12 cannot be implemented |
| BSUID ↔ patient linking policy | product | WA-11 undecided |
