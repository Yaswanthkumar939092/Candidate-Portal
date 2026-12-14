# Feature spec: My Jobs applied list keeps every application apart

Status: delta spec for one fix, written with the code change; not an as-built clause of `docs/spec/clauses/` and it does not use the clause case schema. Source: a local run on 14 December 2026. React reported "Encountered two children with the same key" on My Jobs (`components/my-jobs/applied-jobs-timeline.tsx`).

## Cause

The Applied list keys each card on the application's `receipt` (`lib/services/applicantStatusService.ts`, `id: row.receipt`). The backend builds a receipt from the candidate's e-mail and the Job Opening (`recruitment.api.v1.candidate._receipt_view`, `policy.make_receipt(key, email, row.job_title)`). Two Job Applicants of one candidate for one opening therefore share a receipt. The portal's own `submit` refuses a second application to the same opening, but such pairs still exist: older data, and applicants HR creates in the desk. The local site had three such pairs, one of them Accepted and Open for the same opening.

## Criteria

<a id="apl-1"></a>
**APL-1.** The Applied list draws every application the server returns, once each and in the server's order, also when two of them share a receipt. No two cards share a key. A card whose receipt is unique keeps the receipt as its key, so it keeps its identity when the list is read again.

<a id="apl-2"></a>
**APL-2.** Two applications that share a receipt each show their own status and date.

## Test map

| Criterion | Test |
|---|---|
| APL-1 | `tests/components/my-jobs/applied-jobs-timeline.test.tsx`: draws two applications that share a receipt once each, with no duplicate-key warning |
| APL-2 | same test: each keeps its own status |

## Known gaps

- "View application" asks the backend for the application by receipt (`get_application`). With the backend before `cn-recruitment` branch `candidate-api-one-receipt-per-application` (`docs/candidate-application-receipts.md`, RC-1..RC-5) that answers the first of a pair, so both cards open the same application. With that change every application has its own receipt and each card opens its own; the keys here then never repeat, and APL-1 stays as a guard for a backend that has not been updated.
- Statutory claims: none.
