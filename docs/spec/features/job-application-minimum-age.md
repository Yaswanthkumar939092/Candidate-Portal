# Feature spec: Job application — minimum age checked when the Date of Birth is entered

Status: written before the code change. Helpdesk ticket #5033 (PW-HRMS, "Minimum Age Validation for Job Applications"). Scope:
- the careers job application form (`components/jobs/job-applicant/*`, `components/ui/field-renderer.tsx`, `lib/validation/job-application-validation.ts`, `lib/services/jobOpeningService.ts`);
- the candidate-facing age message in `hybrowlabs/cn-recruitment` (`recruitment/recruitment/applicant_minimum_age.py`, `recruitment/api/v1/candidate.py`).

Customer-neutral: the age is configuration (Employment Type → Minimum Age), never a number in code.

## Current behaviour (before this change)

Described at: Candidate-Portal `main` `0133019`; cn-recruitment `main` `37274bc77`.

- **Configuration.** The minimum age is set per Employment Type (`Employment Type.custom_minimum_age`; blank or 0 means 18, `cn_hrms_core/minimum_age.py`). An opening's type is read from its Job Requisition, then from the opening (`applicant_minimum_age.employment_type_for_opening`).
- **Field list.** The server already sends `minimum_age` and `max_date` (the latest allowed Date of Birth) with the `date_of_birth` field (`recruitment/api/channels/_common.py`, "Date of Birth: cap the picker"). The portal drops both when it maps the field list (`lib/services/jobOpeningService.ts`).
- **On the form.** Nothing checks the age. Any date can be picked, and the field shows a green tick (ticket screenshot).
- **On Next Step.** The draft save is refused for an under-age date, but the portal shows only "We could not save your progress. You can carry on and submit as usual." (`DynamicField.tsx`, `persistDraft`). The candidate is not told why.
- **On Submit.** `submit_application` saves the Job Applicant, and its validate hook refuses with the HR wording: "The candidate does not meet the minimum age requirement for the selected Employee Type. The minimum required age is N years." So the candidate learns about the age only after filling every step.

## Decisions

- **The check runs in the form**, using the `minimum_age` and `max_date` the server sends for that opening. The date picker cannot go past `max_date`. A typed or loaded date after it fails validation at once: on change, on Next Step and on the review step. This uses the same path as the other field rules (JAF-1).
- **Candidate wording**, as asked in the ticket: "You do not meet the minimum age criteria. The minimum required age is N years." N is the opening's minimum age. Every refusal the candidate can see uses this text: the form, the draft save and submit. HR screens (the Job Applicant desk form, Employee) keep their wording, which names the record ("The candidate…", "The employee…").
- **Server stays the authority.** `submit_application` checks the age before saving and refuses with the candidate wording (422). The validate hook still refuses every other path.
- **Nothing to configure.** A field without `max_date` (another channel, an older server) is not limited by the form; the server check still applies.

## Criteria

<a id="ma-1"></a>
**MA-1.** The portal keeps `minimum_age` and `max_date` from the field list on the mapped field.

<a id="ma-2"></a>
**MA-2.** A Date field with `max_date` renders its date input with `max` set to that date.

<a id="ma-3"></a>
**MA-3.** A Date of Birth after `max_date` fails field validation with "You do not meet the minimum age criteria. The minimum required age is N years." (N = `minimum_age`). This blocks Next Step and, on the review step, Submit, with the step and message listed (JAF-6).

<a id="ma-4"></a>
**MA-4.** A date on or before `max_date` passes. An empty value is left to the required check. A field without `max_date` is not limited by age.

<a id="ma-5"></a>
**MA-5.** cn-recruitment: `applicant_dob_error` (used by the portal's draft save and the campus and careers channel saves) returns the candidate wording with the opening's minimum age, or None when the date meets it or is empty.

<a id="ma-6"></a>
**MA-6.** cn-recruitment: `v1.candidate.submit_application` refuses an under-age Date of Birth with the candidate wording and HTTP 422, before the applicant is saved.

<a id="ma-7"></a>
**MA-7.** cn-recruitment: the Job Applicant validate hook (desk and every other path) keeps the HR wording.

## Test map

| Criterion | Test |
|---|---|
| MA-1 | `tests/lib/services/job-application-form-rules.test.ts`: `keeps the minimum age rule of the Date of Birth`, `keeps it on the campus form too`; `tests/lib/services/jobOpeningService.test.ts` (no rule from an older server) |
| MA-2 | `tests/components/ui/field-renderer.test.tsx` (Date Field Type): `caps the date picker at the latest allowed date`, `leaves a date without a rule open` |
| MA-3, MA-4 | `tests/lib/validation/job-application-minimum-age.test.ts`: `refuses a date after the latest allowed date with the age`, `accepts the latest allowed date and earlier`, `leaves empty to the required check`, `does not limit a field without a rule`; review-step test: `blocks submit while the Date of Birth is under the minimum age` |
| MA-5, MA-7 | cn-recruitment `recruitment/recruitment/tests/test_applicant_minimum_age_message.py`: `test_portal_message_uses_candidate_wording_and_opening_age`, `test_no_message_when_old_enough_or_empty`, `test_desk_hook_keeps_hr_wording` |
| MA-6 | cn-recruitment `recruitment/api/v1/test_submit_minimum_age.py`: `test_under_age_submit_refused_with_candidate_wording`, `test_old_enough_submit_passes_the_age_gate` |

## Known gaps

- `max_date` is computed when the form loads. A form left open across midnight uses the previous day's limit until it reloads; the server check on submit uses today.
- The campus application (`app/campus-apply`) uses the same field mapping and validation, so it gets the same check (its fields come from `campus.get_application_fields`, which sends the same rule).
- Other forms that render a Date with a server `max_date` get the calendar cap (MA-2) too: the onboarding and pre-offer Date of Birth, whose server lists already send the Employment Type rule and whose saves already refuse later dates. Before, onboarding's `custom_date_of_birth` used a fixed 18-year cap in the browser; now it uses the configured age, which is what its save enforces.
- A draft saved before an Employment Type's minimum age was raised is refused at submit (MA-6). The desk hook still lets HR keep working on such an applicant.
