# NADRA Nishan Integration

Doc ID: WUMI-HC-007 · v1.0 · Status: **blocked on external access. Nothing is
implemented and nothing is claimed.**

## 1. Verification attempt and result

| Attempt | Result |
|---|---|
| `webfetch https://www.nadra.gov.pk/nishan/` (2026-11-08) | HTTP 403 — no public documentation retrievable from this environment |
| Web search for official Nishan developer docs (2026-11-08) | unavailable (search provider returned HTTP 402) |

Therefore: **no endpoint, auth scheme, payload, scope, price, SLA, or sandbox
exists in this document.** Any such detail written from memory would be
fabricated, and a fabricated identity API is worse than none.

## 2. What must be obtained before a line of code

1. The exact product name and contract: is it "Nishan" verification, a CNIC
   verification API, or a different service? Confirm with NADRA / the reseller.
2. Official API documentation (PDF or portal) with version and date.
3. Authentication method: API key, mTLS, OAuth, signed request, IP allow-list.
4. Request/response schemas, including every error code.
5. Consent wording NADRA requires from the data subject.
6. Sandbox credentials and a test CNIC set.
7. Commercial terms: price per verification, quota, SLA, support channel.
8. Data-retention and audit obligations imposed on the integrator.
9. Legal basis for processing under Pakistani law (`PRIVACY.md` §3 is also
   pending).

## 3. Adapter contract (design, independent of provider specifics)

```
UI (registration) → api_* → adapter → provider
                              ├── own credential (S-08)
                              ├── request built from a canonical DTO
                              ├── response mapped to {status, verified_at, method, evidence_ref}
                              ├── ledger row (provider, request_id, outcome, latency, cost)
                              └── retry only on retryable classes, never on a "not found"
```

Domain effect: `patient_identifiers.verification_status` +
`verification_history` (both absent today). A failed or unavailable provider
must degrade to `unverified`, never block registration (IN-07).

## 4. Rules already decided

- **NADRA-01** An unverified identity is never displayed as verified (ID-06).
- **NADRA-02** No biometric data is stored by Wumi; only the provider's verdict
  and a reference are stored.
- **NADRA-03** The provider's own credential is used; never a human user's
  session.
- **NADRA-04** Every verification attempt is audited, including failures.
- **NADRA-05** The adapter can be disabled by configuration; registration still
  works.

## 5. What is missing in Wumi today

| Item | State |
|---|---|
| `patient_identifiers.verification_status` | absent |
| verification history table | absent |
| adapter skeleton | absent |
| consent wording for identity verification | absent |
| manual review queue for mismatches | absent |
| fallback path when the provider is down | policy written (NADRA-05), not implemented |

## 6. Implications of the block

- Registration works today on a typed CNIC with no verification. That is
  acceptable for a pilot and unacceptable for a claim of verified identity.
- No marketing material may imply identity verification.
- The gap register entry G-07 stays open until §2 is satisfied.

## 7. Acceptance (not met, blocked)

1. §2 items 1–9 obtained and recorded with source and date.
2. Adapter built, tested against the sandbox, and disabled-by-default.
3. Verification status visible and honest in every UI that shows identity.
4. Failure path exercised: provider down → registration still completes as
   `unverified`.
