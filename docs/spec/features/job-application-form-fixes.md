# Feature spec: Job application form — CTC rules, review summary, step names, apply restriction message

Status: written before the code change. Helpdesk tickets (PW-HRMS, reported on UAT): #4658 CTC minimum and amount in words, #4654 review row names and format, #4655 review rows shown incorrectly, #4656 unexplained error on submit. Scope: the careers job application (`app/(portal)/open-jobs/[id]/apply-job/page.tsx` → `components/jobs/job-applicant/*`), the shared amount input (`components/ui/amount.tsx`), the portal proxy allowlist, and `recruitment.api.v1.candidate.submit_application` in `hybrowlabs/cn-recruitment`. This is a delta spec for one change, not an as-built clause of `docs/spec/clauses/`. Customer-neutral: no rule names a customer.

## Current behaviour (before this change)

Described at: Candidate-Portal `main` `4fd6d472b2bc1c81e8e87f208635b991e1f96fb5` (committer date `2026-12-03 12:27:39 +0530`); cn-recruitment `main` `e3e2f45d0c901c3cb2ab1f9d90488f584a87c41d` (committer date `2026-12-02 22:43:58 +0530`).

- **CTC (#4658).** A monetary field renders `AmountInput`; the amount in words is only in a hover/focus tooltip (`components/ui/amount.tsx:48-72`). No minimum applies to any amount; field validation knows phone numbers, the expected joining date and education order only (`lib/validation/job-application-validation.ts:72-170`). A Current CTC of `400` is accepted.
- **Step names (#4654).** A step's title is the backend `section` value, used as is (`lib/services/jobOpeningService.ts:223`, `lib/utils/transformJobFields.ts:11`). It is shown raw in the step nav (`components/jobs/job-applicant/job-applicationstep-nav.tsx:39`), the page heading (`components/jobs/job-applicant/JobApplicantForm.tsx:306`) and the review rows (`components/jobs/job-applicant/job-application-review-step.tsx:240`). The section value comes from the Section Break label of the Job Applicant layout (`cn-recruitment: recruitment/recruitment/doctype/job_applicant_profile_settings/job_applicant_profile_settings.py:190-210`); on UAT two sections are labelled `basic_information` and `personal_details_emp_lead_section`, so those identifiers reach the candidate.
- **Review summary (#4654, #4655).** A collapsed review row shows the first three values of the step that are strings, joined by a space, with no formatting (`components/jobs/job-applicant/job-application-review-step.tsx:205-214`): dates as `2001-10-12`, amounts as `500000`, identity numbers (Aadhaar, PAN) in full, a row with no string value shows nothing. The summary is `max-w-xs truncate` on the same line as the title (`job-application-review-step.tsx:244`), and the page's `<main>` has no `min-w-0` inside a `justify-center overflow-hidden` flex row (`JobApplicantForm.tsx:273,284`).
- **Apply restriction (#4656).** `submit_application` throws the generic "You cannot apply to this opening." whenever `get_apply_restriction` returns a restriction (`cn-recruitment: recruitment/api/v1/candidate.py:222-224`), although the restriction carries a specific message ("You have already joined the organization…" / "As a former employee…", `cn-recruitment: recruitment/api/channels/apply_restriction.py:64-79`). The portal never asks for eligibility before the form: `recruitment.api.channels.careers.get_apply_eligibility` exists (`cn-recruitment: recruitment/api/channels/careers.py:373-383`) but is not in the proxy allowlist (`app/backend/[...path]/route.ts:86-150`), so a blocked candidate fills every step and is refused only at submit. A last-step submit from the step form shows "Submission failed. Please try again." whatever the server said (`components/jobs/job-applicant/DynamicField.tsx:370-372`).

## Decisions

- **Minimum value comes from configuration, not code.** HR sets **Minimum Value** per field in Job Applicant Profile Settings (VALUE RULES band; cn-recruitment `docs/homefirst/application-field-value-rules.md`, FVR-1 … FVR-6). The field list sends it as `min_value`; the portal refuses a filled value below it, and the server refuses the same on submit. "CTC minimum of 6 digits" on UAT is Current CTC and Expected CTC set to `100000` there. A field with no minimum is not limited; an empty optional field stays allowed. The code names no field and no amount.
- **Amount in words** is visible text directly below every amount input, whenever the value has a reading, on every form that uses `AmountInput` (job application, onboarding, pre-offer, direct applicant). It replaces the input's hover tooltip, so the words are not shown twice. Read-only `AmountDisplay` keeps its tooltip.
- **Step names** that look like identifiers (contain `_` and no space) are shown humanised: underscores become spaces, a trailing `section` word is dropped, each word is capitalised (`personal_details_emp_lead_section` → `Personal Details Emp Lead`). A label with spaces is shown unchanged. Only the display changes; the step key (`tab.tab` lower-cased) used for saved data is unchanged. Fixing the labels in the Job Applicant layout on UAT is still recommended (data task, outside this change).
- **Review summary** (collapsed row): up to three visible, filled, non-table, non-attachment, non-checkbox fields, in form order, each formatted: amounts as `₹` with Indian grouping, dates as `DD-MM-YYYY`, values of fields marked **Mask in Review** in Job Applicant Profile Settings (sent as `mask`) shown as their last 4 characters, everything else as text. No field is masked by name. Values are joined with ` · `. A table step keeps "N <label> Added" / "No <label> Added". A step with nothing filled shows "Not filled". The expanded row shows the same formatting for dates and amounts, and identity numbers in full (the candidate is checking their own entry).
- **Review row layout**: the title always shows and wraps if long; the summary sits under the title on narrow screens and to its right from `sm` up, truncated within the space left. `<main>` gets `min-w-0`. I could not reproduce the vanished titles of #4655 from code alone; this removes every unbreakable or non-shrinking piece in that row, which is what can push the title out of a narrow, clipped container.
- **Apply restriction**: the backend answers with the restriction's own message (403). The portal asks `get_apply_eligibility` when the form opens (careers only, not campus invites) and, when the candidate may not apply, shows that message above the form and disables Submit Application. Submit errors on every step show the server's message. `get_apply_eligibility` is added to the proxy allowlist as a GET: it needs a Candidate Portal session and returns only the caller's own restriction (reviewed at cn-recruitment `e3e2f45`).

## Criteria

<a id="jaf-1"></a>
**JAF-1.** A filled field whose configured `min_value` is above 0 fails validation with "<Label> must be at least <minimum>" (amounts as `₹` Indian-grouped) when the value is below the minimum or is not a number, on change, on Next Step and on the review step; at or above it passes; an empty optional field passes; a field with no `min_value` is not limited, whatever its name.

<a id="jaf-2"></a>
**JAF-2.** Every amount input shows the amount in words as visible text below the input while the value has a reading (for example `400` → "Four Hundred Rupees"), and shows none when empty.

<a id="jaf-3"></a>
**JAF-3.** A step name containing `_` and no space is shown humanised in the step nav, the page heading, the review rows and the missing-fields box; a name with spaces is shown unchanged; saved step data keys are unchanged.

<a id="jaf-4"></a>
**JAF-4.** A collapsed review row shows up to three formatted values joined by ` · `: amounts `₹` Indian-grouped, dates `DD-MM-YYYY`, values of fields with `mask` set shown as their last 4 characters (no field is masked by name); numbers are included as well as strings; a table step shows "N <label> Added" / "No <label> Added"; an empty step shows "Not filled". *Since `job-application-review-cards.md`: the values are shown as chips (RV-4) and the table wording is "added".*

<a id="jaf-5"></a>
**JAF-5.** A review row's title is always rendered and may wrap; the summary has its own line below `sm` and shares the line from `sm` up, truncated without pushing the title; the page `<main>` can shrink below its content width. *Since `job-application-review-cards.md`: the summary line is replaced by chips (RV-6).*

<a id="jaf-6"></a>
**JAF-6.** The review step refuses to submit while any field fails JAF-1 (or another field rule), listing the step and field, as it does for missing required fields.

<a id="jaf-7"></a>
**JAF-7.** `submit_application` refused by an apply restriction answers 403 with the restriction's message, not "You cannot apply to this opening."

<a id="jaf-8"></a>
**JAF-8.** When `get_apply_eligibility` says the candidate may not apply, the careers form shows its message above the form and Submit Application is disabled; when it says they may, or the call fails, the form behaves as before; campus invites do not call it.

<a id="jaf-9"></a>
**JAF-9.** A submit error from the step form or the review step shows the server's message; only when there is none does it fall back to "Submission failed. Please try again."

<a id="jaf-10"></a>
**JAF-10.** The proxy forwards `recruitment.api.channels.careers.get_apply_eligibility` (GET).

## Test map

| Criterion | Test |
|---|---|
| JAF-1 | `tests/lib/validation/job-application-min-value.test.ts`: `refuses a value under the configured minimum`, `accepts a value at or above it`, `refuses a value that is not a number`, `limits nothing without a configured minimum, whatever the field is called`; the field list carries `min_value` / `mask`: `tests/lib/services/job-application-form-rules.test.ts` |
| JAF-2 | `tests/components/ui/amount-input-words.test.tsx`: `shows the amount in words below the input`, `groups Indian style and reads lakhs`, `shows no words when empty`, `keeps the adornment inside the input box, not next to the words` |
| JAF-3 | `tests/lib/utils/job-application-display.test.ts`: `formatStepLabel` cases; `tests/components/jobs/job-applicant/job-application-review-step.test.tsx`: `shows humanised step names`; `tests/components/job-applicant-form.test.tsx`: `shows a humanised step name in the heading` |
| JAF-4 | `tests/lib/utils/job-application-display.test.ts`: `formatFieldValue` cases and `buildReviewChips: JAF-4 values`; review-step test: `shows a formatted summary`, `renders step tabs, toggle collapse/expand, and displays dynamic summaries` (one chip per value since RV-4) |
| JAF-5 | review-step test: `keeps the title and chips as separate, wrapping elements` (replaced by RV-6; class contract only, see Known gaps) |
| JAF-6 | review-step test: `blocks submit while a value is under its configured minimum`, `allows submit once the value meets the minimum` |
| JAF-7 | cn-recruitment `recruitment/api/v1/test_submit_restriction_message.py`: `test_submit_refused_with_restriction_message`, `test_restriction_without_message_falls_back_to_generic_refusal`, `test_no_restriction_is_not_refused` |
| JAF-8 | `tests/components/job-applicant-form.test.tsx`: `shows the apply restriction and disables submit`, `shows no restriction when the candidate may apply or the check has not answered`; review-step test: `shows the apply restriction and disables submit`; `tests/lib/services/apply-eligibility.test.ts` |
| JAF-9 | review-step test: `shows the server message when submit fails`. The step form's last-step submit (`DynamicField.tsx`) is not reached in the careers flow (the review step is always last); its message change is covered only by the existing `job-application-step.test.tsx` fallback case: UNVERIFIED for a server message |
| JAF-10 | `tests/delivery/proxy.test.ts`: `proxies the candidate's own apply eligibility read`, `does not open apply eligibility's neighbours` |

## Known gaps

- Until HR sets Minimum Value and Mask in Review on a site, nothing is limited or masked there (no rule is assumed for a customer). UAT setup: Current CTC and Expected CTC → `100000`; Mask on PAN and Aadhaar.
- JAF-5 is checked in jsdom by class contract only; jsdom has no layout. The row layout was checked by rendering an equivalent static page in headless Chromium at 390 px (title on its own line, wraps; summary below, truncated) and 900 px (title and summary on one line), not the running app and not in the suite.
- The onboarding and pre-offer review steps build their own summaries (`components/onboarding/steps/review-step.tsx:160-170`, `components/pre-offer-form/pre-offer-review-step.tsx:150-160`) and are not changed here; they can adopt `buildReviewSummary` later.
- Step names on UAT should be corrected at the source (Job Applicant Section Break labels).
