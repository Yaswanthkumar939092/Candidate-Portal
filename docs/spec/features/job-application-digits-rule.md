# Feature spec: Job application form — configured digit count, and rules on values the form loads

Status: written before the code change. Helpdesk #4661 (PW-HRMS, UAT): "Add validation on number it should be 10 digit" — the careers form showed Phone Number `8882` with a green tick and no error. Scope: the careers job application (`components/jobs/job-applicant/*`, `components/ui/field-renderer.tsx`, `lib/validation/job-application-validation.ts`, `lib/services/jobOpeningService.ts`). Server side: cn-recruitment `docs/homefirst/application-field-digits-rule.md` (FDR-1 … FDR-6). This is a delta spec for one change. Customer-neutral: no rule names a customer.

## Current behaviour (before this change)

Described at: Candidate-Portal `main` `4ec88e2c9ef963cc68a057be1de2add083d27151` (2026-12-04 13:15 +0530); cn-recruitment `main` `95f3e33a615ed45323e87e6862f16b9d168a2456`.

- `validateJobAppField` refuses a filled value that is not exactly 10 digits on any field it guesses is a phone (label or fieldname contains "phone", "mobile", "contact number", …; `lib/validation/job-application-validation.ts`). The phone input strips non-digits and caps at 10 characters (`components/ui/field-renderer.tsx`, `normalizeInputValue`, `maxLength={10}`).
- The rule runs when the candidate types (`clearFieldError` in `DynamicField.tsx`) and on Next Step (`validateRequiredFields`). A value the form **loads** — from the candidate's saved draft (`get_draft`, OPS-1098) or the account pre-fill — fires no change, so it is not checked until Next Step: `8882` loaded from a draft renders with the green "filled" style and no message. Reproduced in a test: typed `8882` shows "Please enter a valid 10-digit phone number"; the same value loaded as a form value shows nothing.
- The server checks no digit count at all (FDR §1), so the portal is the only guard.
- The field list carries `min_value` and `mask` from configuration (JAF-1, JAF-4), not a digit rule.

## Decisions

- **Digit count comes from configuration.** HR sets **Digits** per field in Job Applicant Profile Settings (VALUE RULES band, FDR-1 … FDR-5). The field list sends it as `digits`. A field with `digits` > 0 must hold exactly that many digits once spaces, hyphens, dots and brackets are ignored; the message is "<Label> must be exactly <N> digits", the server's wording. The server refuses the same on submit. "10-digit phone" on UAT is Phone Number → Digits `10` there.
- **The existing phone guess stays as the fallback** for a field with no configured rule, unchanged, so no site loses the validation it has today. A configured `digits` replaces it on that field (a site that sets 12 is not held to 10). Removing the guess is a separate decision.
- **The phone input's length cap follows the rule**: `digits` when set, else 10 as today.
- **Rules apply to values the form loads**: a filled field that fails a field rule shows its message as soon as it renders, whether the value was typed, loaded from a draft or pre-filled, and loses it as soon as it is corrected. An empty field shows no message until Next Step (the mandatory rule's business, as today).

## Criteria

<a id="jdr-1"></a>
**JDR-1.** The careers field list maps the backend's `digits` onto each field (number, 0 when absent).

<a id="jdr-2"></a>
**JDR-2.** A filled field with `digits` N > 0 fails with "<Label> must be exactly N digits" when it is not exactly N digits (spaces, hyphens, dots, brackets ignored; any other character fails), on change, on Next Step and on the review step; exactly N passes; an empty optional field passes. A field without `digits` and not guessed to be a phone is not limited, whatever its name; a guessed phone without `digits` keeps today's 10-digit rule.

<a id="jdr-3"></a>
**JDR-3.** A filled field that fails a field rule shows its message when the step renders with a loaded value (draft or pre-fill), with no typing; correcting it removes the message.

<a id="jdr-4"></a>
**JDR-4.** The phone input accepts at most `digits` characters when set, else 10.

## Test map

| Criterion | Test |
|---|---|
| JDR-1 | `tests/lib/services/job-application-form-rules.test.ts`: `carries the configured digit count` |
| JDR-2 | `tests/lib/validation/job-application-digits.test.ts` |
| JDR-3 | `tests/components/jobs/job-applicant/loaded-value-rules.test.tsx` |
| JDR-4 | same file: `caps the phone input at the configured digit count` |

Run: `npx vitest run tests/lib/validation/job-application-digits.test.ts tests/lib/services/job-application-form-rules.test.ts tests/components/jobs/job-applicant/loaded-value-rules.test.tsx`.

Manual on UAT: cn-recruitment spec TC-M1 … TC-M5.

## Known gaps

- Until an admin sets Digits, the server checks no length (the portal keeps its phone guess).
- The `+91` shown before the phone input is fixed text; the rule counts digits and knows no countries.
