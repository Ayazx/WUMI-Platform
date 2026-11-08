# Appointment Orchestration

Doc ID: WUMI-INT-003 · v1.0 · Status: the booking engine exists; the
multi-channel orchestration around it does not.

## 1. What exists (verified)

| Piece | Evidence |
|---|---|
| Slot computation | `api_get_provider_schedule`, `authz.advisory_next_free`, `is_bookable_window` |
| Booking | `api_book_appointment` with slot uniqueness and a race test (`race_test.sql`) |
| Desk queue | `/queue`: arrive / no-show / cancel; `api_arrive_appointment` is atomic and resumable |
| Reminder prefs | `appointment_reminders`, `reminder_preferences`, `authz.reminder_leads_valid` |
| Notifications | `notifications`, `provider_notification_ledger`, `outbox_entries` |

## 2. What does not exist

No WhatsApp channel, no SMS, no email, no delivery receipt, no reschedule-by-
reply, no waitlist automation. A reminder preference can be stored; nothing
sends it yet.

## 3. Rules

- **AO-01** The database is the single source of appointment truth. A channel
  may display state; it may not hold it.
- **AO-02** Confirmation is a state transition in `appointments`, never a
  message. Send after commit, never before (WA-03).
- **AO-03** Every external action carries an idempotency key derived from
  `(appointment_id, action, due_at)`.
- **AO-04** Double-booking is prevented by the slot constraint inside the
  transaction, not by a pre-check in a UI.
- **AO-05** A channel failure never blocks a desk booking; it degrades to
  "notified: no".
- **AO-06** Reschedule by reply re-checks availability at the moment of booking;
  an offered slot can be gone.
- **AO-07** Every orchestration step is recorded in `provider_notification_ledger`
  with channel, template, status, and failure reason.

## 4. Flow (target)

```
book (desk | patient app | chat)
  → commit appointment
  → schedule reminders from reminder_preferences
  → at due time: render template → send via channel adapter
  → receive status → update ledger
  → receive reply → map intent → RPC (confirm / reschedule / cancel)
  → on failure or ambiguity → escalate to reception queue
```

## 5. Failure matrix

| Failure | Behaviour |
|---|---|
| Channel down | booking stands; ledger row `failed`; reception sees a badge |
| Patient replies after the slot passed | offer next free slots, do not resurrect |
| Duplicate reply | idempotent: same action, one transition |
| Reply in an unsupported language | escalate to a human, never guess |
| Appointment cancelled while a reminder is in flight | send nothing further; log `suppressed` |

## 6. Acceptance (not met)

1. A reminder is sent once and only once across a job re-run.
2. A confirmation reply changes state exactly once.
3. A failed send appears on the desk within one refresh.
4. No message is sent for a cancelled or fulfilled appointment.
