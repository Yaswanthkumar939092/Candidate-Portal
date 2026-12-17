# Feature spec: Job application review step — section cards with progress, chips and status

Status: written before the code change. Scope: the careers job application's last step, `components/jobs/job-applicant/job-application-review-step.tsx`, and its display helpers in `lib/utils/job-application-display.ts`. Display only: what is saved, validated and submitted does not change. Customer-neutral: no rule names a customer; step titles come from the Job Applicant layout.

## Current behaviour (before this change)

Described at: Candidate-Portal `main` `0133019`.

- The step opens with a small "Review All Details" heading and a separator.
- Each step is a plain row: the title on the left and one muted line on the right with up to three values joined by ` · ` (JAF-4), or "N <label> Added" / "No <label> Added" for a table step, or "Not filled", then a chevron.
- Nothing on the row says whether the step is complete. Missing or invalid fields are listed only in the red box above the rows.

## Decisions

- **Header.** "Review all details" as the section heading (an `h2`, because the page above it already has the `h1` "Review & Submit"), with the line "Check everything below before you submit. Open any section to edit it." On the right (below the text on narrow screens) is "X of N sections complete" with a progress bar.
- **Complete** means the same check the Submit button uses: no visible required field is empty and no filled field breaks a field rule (JAF-1, JAF-6). A step with nothing required and nothing filled counts as complete.
- **Icon per step.** The icon is chosen from words in the step title, because titles come from configuration. Only the icon depends on this, and an unknown title gets a document icon. No behaviour depends on the icon.
- **Values as chips.** The same values as JAF-4 (formatting and masking unchanged), each in its own rounded chip. A table step shows "N <label> added" / "No <label> added" (lower-case "added", which changes the JAF-4 wording). An empty step shows "Not filled". "Not filled" and "No <label> added" are amber when the step is incomplete and muted otherwise.
- **Status.** A complete step shows a green tick; an incomplete one shows an amber "!". Each has an accessible name ("Complete" / "Needs attention").
- **Campus applications** hide the red box until the candidate presses Submit (existing behaviour). The amber marks follow the same rule: before that, an incomplete row shows no mark and a muted chip. The count is shown from the start in both flows.
- **Unchanged.** Expanding a row, "Edit this section", the red box of missing and invalid fields with links to the step, the declaration, and when Submit is enabled.

## Criteria

<a id="rv-1"></a>
**RV-1.** The review step shows the `h2` heading "Review all details", the line "Check everything below before you submit. Open any section to edit it.", and "X of N sections complete" with a `progressbar` whose value is X and whose maximum is N. N is the number of steps reviewed and X the number that are complete.

<a id="rv-2"></a>
**RV-2.** A step is complete when none of its visible required fields is empty and no filled field fails a field rule. That is the same check that blocks Submit, so the count and the red box always agree.

<a id="rv-3"></a>
**RV-3.** Each row shows an icon chosen from the title. The rules are checked in this order, and the first match wins:

| Words in the title | Icon |
|---|---|
| education, qualification | graduation cap |
| professional, experience, employment, work | briefcase |
| address, location | map pin |
| salary, ctc, compensation | rupee |
| source, rating, referral | star |
| basic information, birth | calendar |
| basic details, contact, profile | person |
| anything else | document |

<a id="rv-4"></a>
**RV-4.** A collapsed row shows its summary as separate chips: up to three values formatted as in JAF-4, or one chip "N <label> added" / "No <label> added" for a table step, or one chip "Not filled". The "Not filled" and "No <label> added" chips are amber when the step is incomplete and its problems are shown (RV-7).

<a id="rv-5"></a>
**RV-5.** A complete row shows a tick named "Complete"; an incomplete row whose problems are shown (RV-7) shows "!" named "Needs attention".

<a id="rv-6"></a>
**RV-6.** The row title is always rendered and may wrap. On narrow screens the chips sit on their own wrapping line below the title. From `sm` up they share the title's line, right-aligned, and each chip truncates on its own, keeping its full text as a tooltip. This replaces the summary-line contract of JAF-5.

<a id="rv-7"></a>
**RV-7.** On the careers form an incomplete row is marked at once. On a campus application (`isCampus`) the "!" and the amber chip appear only after the candidate presses Submit, when the red box also appears. The count (RV-1) shows from the start in both.

## Test map

| Criterion | Test |
|---|---|
| RV-1 | review-step test: `shows how many sections are complete`, `titles the section below the page heading` |
| RV-2 | review-step test: `counts a step with a missing or invalid field as incomplete` |
| RV-3 | `tests/lib/utils/job-application-display.test.ts`: `reviewStepIcon` cases; review-step test: `gives each row a decorative icon` |
| RV-4 | display test: `buildReviewChips` cases and the JAF-4 value cases; review-step test: `renders step tabs, toggle collapse/expand, and displays dynamic summaries`, `displays correct summary when table field has no items added`, `shows a formatted summary` |
| RV-5 | review-step test: `marks complete and incomplete steps`, `shows Not filled muted when the empty step needs nothing` |
| RV-6 | review-step test: `keeps the title and chips as separate, wrapping elements` (class contract only, as for JAF-5) |
| RV-7 | review-step test: `shows campus problems only after a submit attempt` |

## Known gaps

- Layout is checked by class contract in jsdom, plus a headless Chromium screenshot at 390 px and 1280 px taken outside the suite.
- Icons follow English words in step titles. A site whose titles use other words gets the document icon, which looks plain but works the same.
