# External Healthcare Systems

Doc ID: WUMI-INT-005 · v1.0 · Status: none implemented. This document states the
contract each class must satisfy, not a claim that it exists.

## 1. Classes and their realistic interfaces

| Class | Likely interface | Verified? |
|---|---|---|
| Hospital information system (HIS) | HL7 v2.x over MLLP, or FHIR R4 | `[PENDING — per customer]` |
| External EHR | FHIR R4 REST | spec known; no partner yet |
| Reference laboratory | HL7 v2 ORU^R01, or a vendor portal/CSV | `[PENDING — per lab]` |
| Imaging / PACS | DICOM + DICOMweb, or HL7 order | `[PENDING]` |
| Pharmacy benefit / claims | `[PENDING — payer dependent]` | unverified |
| Government health systems | `[PENDING — jurisdiction dependent]` | unverified |
| National identity | see `05-HEALTHCARE/NADRA-NISHAN-INTEGRATION.md` | blocked |

No interface may be implemented from a vendor's marketing page. Obtain the
interface specification document, with version and date, first.

## 2. Rules that apply to every class

- **EXT-01** One adapter per system, one credential per adapter (S-08).
- **EXT-02** Adapters call `api_*` RPCs; they never write domain tables (IN-01).
- **EXT-03** Every inbound record is matched by an explicit identifier (order
  id, then national id). Name matching is forbidden (LAB-01).
- **EXT-04** Every imported clinical value is marked with its source and is
  provisional until a human signs it (HC-02, LAB-02).
- **EXT-05** Unknown codes and units are rejected, not coerced.
- **EXT-06** A partner outage degrades a feature, never the clinical core
  (IN-07, RL-06).
- **EXT-07** Contract tests run against recorded fixtures in CI, not against a
  live partner (IN-08).

## 3. HL7 v2 vs FHIR decision

- Use **HL7 v2** when the partner only speaks v2. Implement only the segments
  needed (MSH, PID, PV1, ORC, OBR, OBX), with a strict parser that rejects an
  unexpected segment rather than skipping it.
- Use **FHIR R4** when the partner supports it, because the internal model is
  already FHIR-shaped (`05-HEALTHCARE/FHIR-R4-STANDARDS.md`).
- Never build a general-purpose HL7 engine before a real partner exists. A
  generic engine with no test data is a liability.

## 4. Data-quality obligations on import

| Check | Reject when |
|---|---|
| Patient match | zero or more than one candidate |
| Order match | order id unknown to Wumi |
| Units | unit not in the mapping table |
| Reference range | range impossible (low > high) |
| Timestamp | result time before order time |
| Duplicate | same order + analyte + value already imported |

A rejected record is quarantined with a reason and is visible to the receiving
facility. Silent drops are prohibited.

## 5. Acceptance for any partner integration

1. Interface spec obtained and recorded (document, version, date).
2. Sandbox or recorded fixture set exists.
3. Contract test green in CI.
4. Failure path exercised: partner down, malformed record, duplicate record.
5. Quarantine queue visible to staff.
6. Core clinical workflow verified with the adapter disabled.
