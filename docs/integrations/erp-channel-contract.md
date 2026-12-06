# Wumi channel product contract

**Status · 6 December 2026.** The current candidate adds a credential-gated Meta reminder and callback lane alongside the deterministic offline acceptance harness. Deployment and synthetic verification are documented in the [dental WhatsApp runbook](dental-whatsapp-runbook.md). Reception uses the staff scheduling operations. Patient or proxy booking from WhatsApp, chat and voice requires a separate authorized principal at the same booking boundary. Provider sessions, sends, patient enrolment and external processing await facility dental acceptance and authorized sandbox evidence.

## Shared operations

| Operation | Boundary and response |
|---|---|
| Resolve facility | Match the provider connection to exactly one active organization. Resolve a location and service explicitly when the account serves several. Keep integration state outside appointment state. |
| Verify actor | Establish scoped patient or proxy authority independently of phone possession. An ambiguous actor or outdated contact version enters a staff queue with a neutral response. |
| Offer | Query the canonical scheduling port for a complete resource tuple and duration in facility time. Store an opaque offer reference bound to tenant, scoped patient/proxy, intent, interval, resource versions and expiry. A reply cannot substitute identifiers or hold resources outside the domain. |
| Confirm | Require explicit confirmation against the current offer. Record a stable UUID operation ID and request hash. Apply the authorized booking port, which returns a committed appointment ID, a conflict, a domain refusal or an unresolved outcome. A conflict requests current alternatives. An unresolved result requires lookup or same-key recovery before generating a replacement request. |
| Move or cancel | Reference the authorized, current appointment and expected version. A failed move leaves the original booking intact. A completed action generates a canonical receipt from the new appointment outcome. |
| Callback | Create one owned request with facility, service, deadline and an opaque source reference. Acknowledgement confirms that the request reached the queue. A staff member records the disposition. |

The reception tranche uses `api_get_dental_slots` and `api_book_dental_appointment`, including organization, practitioner, chair and assistant. The booking RPC also receives patient, start/end and request ID. The future channel port must reuse the same transactional booking invariants with explicit patient or proxy authorization and current location/service membership. Provider credentials grant connectivity to provider assets. Restrict production calls to Wumi through an authenticated and narrowly authorized application identity, with expiry, intent and actor binding checked at the domain boundary.

## Durability and provider reconciliation

- Inbound records use a unique key of provider, verified connection and provider event ID. Verify the provider signature over the original request bytes, parse and size-limit inputs, durably persist admissible events, then acknowledge. Unknown or disconnected connections produce no clinical action.
- Persist single-use confirmation state and the operation ID as durable records so a worker restart or replay can reconcile against the committed operation. Keep the transport event key distinct from the booking operation key.
- Persist an outbox intent in the same transaction as the authorized domain change. Scope the intent to destination version, preference purpose, case version, current template version and locale. Revalidate just before dispatch. Use provider idempotency only where the provider contract supports it. After ambiguous acceptance, match a receipt or route to owner review before deciding on another send.
- Record delivery facts independently from workflow facts. Provider accepted, sent, delivered, read and failed describe transport. Replied, committed, attended and follow-up completed describe care workflow. Bind each receipt to its connection and provider message ID. Track contradictory statuses for review and preserve the audit timeline.
- Keep template variables on a strict allowlist. Keep charts, sensitive service details, medication, result values, identifiers, payment credentials, conversational free text and contact data out of telemetry and neutral outbound templates. Use authenticated portal transitions for sensitive content. Carefully review facility names and logos as potential disclosure on a shared phone. Log opaque IDs and outcomes with documented retention.

## Meta WhatsApp journey

1. A subscribed facility admin maps its Meta business portfolio, account/number and authorized templates. Verify asset ownership and assignment, choose official Embedded Signup version and Graph release, store token references in the secret manager, confirm least privilege and record who can reconnect or disconnect. Validate current Meta Business Verification and App Review requirements for the selected distribution model. Keep app secret and verification tokens distinct.
2. Register and test webhooks, send through a dedicated test number, subscribe only to required event types and check callback ownership. Confirm messages, status, template quality/approval and relevant account events. Classify fatal provider errors, safe retryable errors and ambiguous outcomes. Record the pinned API version, rollout date and evidence from the authorized sandbox. 
3. Use approved templates where Meta requires them and check the service window before any session reply. Version localized copy, purpose, language and variables. Use explicit recipient opt-in, auditable withdrawal and location-level controls. Finalize data processing, local legal review, allowable message categories, privacy notices and staff escalation before release.
4. Show active or paused connection, granted scope, token rotation health, delivery errors, blocked or paused templates, opt-outs, case outcomes and provider spend by facility. Rate-limit and cap sends. Disabling a connection suspends planned work and quarantines unresolved dispatches. Compare billed delivery to completed workflows. Keep category/market price updates configuration-backed and reconcile actual provider invoices.

Meta documents v4 as the successor to Embedded Signup v2/v3 and is evolving its account model. Verify the facility's account layout and supported Graph version in its authorized Sandbox before pinning a release. Meta specifies a 24-hour service window for free-form responses and per-message pricing rules that depend on category, market and delivery. Consult the current documents when enabling any sender. [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) · [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview/) · [Graph API versioning](https://developers.facebook.com/docs/graph-api/changelog/versions/) · [Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/) · [Business Messaging Policy](https://business.whatsapp.com/policy)

## Channel product boundaries

| Channel | Acceptance beyond shared operations |
|---|---|
| WhatsApp | Pilot approved facility templates for confirmation, move/cancel, reminders and staffed callbacks. Add waitlist, no-show recovery, recalls, intake and generic follow-up after owner and consent checks. Test account disconnect, template pause, stale recipient and ambiguous sends with a permitted test number. |
| Web chat | Accessible keyboard interaction, authenticated recovery and a staff path from every flow. Bind resumed conversations to current account and grant. |
| Voice | Read back unambiguous date, local time, location and service. Test keypad, code-switching, failed or dropped calls and staffed transfer. Follow facility-approved recording, disclosure and urgent escalation decisions. Limit generated outputs to allowed intents and typed commands. |

All channels require a staffed escalation path for identity mismatches, clinical questions, uncertain language and accounting exceptions. Keep urgent and clinical decisions with site-authorized people. In reminders and follow-up measure completed care workflow, patient effort, delivery rework and staff minutes alongside reach.

## Local receipt and pending integration

Run `node --test scripts/erp-channel-contract.test.mjs` in the hospital web app. The test fixture injects the scheduling result and samples concurrent confirmations, conflict alternatives, expired offers, authority mismatch, stale destinations, opt-out, ambiguous acceptance, duplicate dispatch and receipt ordering. Fixture maps are intentionally in-memory so the contract can run deterministically. The SQL concurrency acceptance belongs to the database suite. Hosted evidence remains due for the real multi-channel race, durable inbox/outbox, principal handoff, provider policy, localization and accessibility, recovery queues, billing and release toggles.
