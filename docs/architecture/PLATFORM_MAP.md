# Platform map

One source of truth · multiple applications · shared rules · explicit sync · strict tenant isolation.

```
Applications          hospital-web (Next.js)   mobile (Flutter, own repo)   desktop (Flutter, selective)
                                     \                 |                        /
                                      \---- api-contracts (OpenAPI) ---------/
                                                     |
Wumi Core (domain APIs)   identity · organization · patient identity · clinical · operations
                          financial · commercial · ai · interoperability · governance
                                                     |
Data / infra              PostgreSQL (Supabase) · local SQLite (clients) · object storage
                          outbox workers · AI gateway · observability
```

## Domain ownership (no cross-domain table writes)

| Domain | Owns | Exposes |
|---|---|---|
| Identity & Access | users, sessions, roles, permissions, devices | `/api/v1/identity` |
| Organization | orgs, facilities, departments, memberships | `/api/v1/organizations` |
| Patient Identity | patient records, identifiers, duplicate reconciliation | `/api/v1/patients` |
| Clinical | encounters, notes, diagnoses, orders, results, prescriptions | `/api/v1/clinical` |
| Operations | appointments, queue, admissions, referrals, reminders | `/api/v1/appointments` |
| Financial | invoices, payments, refunds, claims, reconciliation | `/api/v1/billing` |
| Commercial | inventory, suppliers, procurement | `/api/v1/inventory` |
| AI | gateway, routing, provenance, evals | `/api/v1/ai` |
| Interoperability | FHIR R4, terminology, national adapters | `/api/v1/integrations` |
| Governance | audit events, consent, retention, access history | internal + `/api/v1/audit` |

## Non-negotiables

- Patient identity uses a Wumi-generated ID. CNIC/passport are validated attributes, never the primary key.
- No automatic patient merges on name or phone.
- Clinical notes are append-only versions; amendments create new versions.
- Financial postings are idempotent.
- Offline actions are shown as `local → syncing → confirmed`, never as confirmed before server acknowledgement.
- AI output is a draft until an authorised clinician signs it, with model/prompt version stored.
