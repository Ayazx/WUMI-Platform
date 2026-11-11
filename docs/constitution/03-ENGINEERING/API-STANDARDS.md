# API Standards

Doc ID: WUMI-ENG-005 · v1.0 · Scope: the `api_*` RPC surface and the two HTTP
routes that wrap it.

## 1. The surface today

| Surface | Transport | Consumers |
|---|---|---|
| `public.api_*` (127 functions) | PostgREST via `supabase-js` | Flutter app, workstation server actions |
| `/api/v1/patients/lookup` | Next route handler | workstation (browser) |
| `/api/v1/worklist` | Next route handler | workstation (browser) |

There is no FastAPI/Node service. Adding one is an ADR-level decision (R-11).
The RPC surface **is** the API; the two HTTP routes are thin adapters that
reuse the same session and the same authority checks.

## 2. Contract rules

- **API-01** An RPC's argument names and refusal strings are public contract. A
  rename is a breaking change and needs a new function name plus a deprecation
  window.
- **API-02** Every RPC returns a JSON object, not a bare scalar and not an array
  at top level. `{ok: true, ...}` on success; errors raise rather than return
  `{ok:false}` so a caller cannot forget to check.
- **API-03** Every refusal is `P0001` with a stable code. Current vocabulary:

  | Code | Meaning | UI behaviour |
  |---|---|---|
  | `invalid_argument` | bad or missing input | inline field error |
  | `not_found` | record absent or not visible | "no match" state |
  | `insufficient_authority` | role/permission/consent missing | banner, no retry |
  | `consent_required` | patient has not granted scope | banner + grant path |
  | `contraindicated_blocked` | safety check failed | banner + override path |
  | `conflict` | state changed under the caller | re-read and retry |
  | `already_claimed` | inbox item taken | refresh list |
  | `idempotency_key_reused` | same key, different amount | banner + support |
  | `verification_unavailable` | no licensed/enabled provider | "saved as unverified" |
  | `consent_required` / `consent_invalid` | identity check without valid consent | banner + consent path |
  | `ciphertext_context_mismatch` | ciphertext belongs to another row | security alert, no retry |

- **API-04** An RPC that mutates money or clinical state writes exactly one
  audit row, with actor, action, entity, entity id, and reason where an override
  applies.
- **API-05** Read RPCs are audited too when they expose PHI (S-03). That means
  they are `VOLATILE` (DB-14).
- **API-06** Pagination is server-side and bounded (DB-22, R-16).
- **API-07** No RPC returns a cipher column (DB-16), a full CNIC, or another
  patient's identifiers.
- **API-09** Any RPC that creates money or a billed external call accepts an
  `idempotency_key` and treats a replay as success. Implemented for
  `api_record_payment` (unique per organization; a reused key with different
  arguments raises `idempotency_key_reused`), proven by
  `tests/payment_idempotency_test.sql`. Callers must send one — G-78.
- **API-10** An external-call RPC has two halves: the request RPC (permission,
  consent, idempotency, `pending`) and the outcome RPC (adapter only, terminal
  states immutable). `api_start_identity_verification` /
  `api_record_identity_verification` are the reference implementation.
- **API-08** Time fields are ISO-8601 UTC strings. Money fields are integer
  paisa. Counts are integers, never strings.

## 3. HTTP route rules (the two that exist, and any future one)

- **API-09** A route handler authenticates from the session cookie, never from a
  body-supplied user id or organization id.
- **API-10** A route handler validates input before calling an RPC, returns
  `400` for shape errors, `401`/`403` for auth, `404` for not-visible, `409` for
  conflict, and `500` only for genuine faults. A `200` with `{error: ...}` is
  rejected.
- **API-11** Route responses use a stable envelope:
  `{data, error: null}` or `{data: null, error: {code, message}}`.
- **API-12** No secret, service-role key, or internal id in a route response.
- **API-13** A route that starts returning a new field is compatible; removing or
  retyping one requires `/api/v2` or an ADR (R-14).

## 4. Versioning and deprecation

- **API-14** The `api_*` surface is versioned by *addition*. A v2 function is a
  new name (`api_v2_*`) that delegates or replaces; the old one keeps working
  until every consumer is migrated and a deprecation date has passed.
- **API-15** A deprecated RPC logs one warning row the first time it is called
  per actor per day, so removal is evidence-driven, not hopeful.
- **API-16** Deprecation policy: announce in the migration comment, keep for at
  least one full app release cycle, then drop with an ADR.

## 5. Integration boundary (future)

Anything external — NADRA, Meta/WhatsApp, payment rails, lab interfaces, FHIR —
MUST enter through an adapter that:

1. owns its own credential (S-08),
2. maps the external payload into a Wumi domain RPC,
3. records provider, request id, and outcome in an integration ledger table,
4. retries only idempotent, retryable failures,
5. never writes a domain table directly.

None of these adapters exist yet. Their contracts are specified in
`07-INTEGRATIONS/INTEGRATION-STANDARDS.md`; nothing there is claimed as
implemented.
