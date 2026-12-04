# Feature spec: Open Jobs free-text search combined with filters (PWHR-3058)

Status: written with the code change. Parent: PWHR-3054 (helpdesk ticket 4490, requirement 2.3 Search Box). Scope: the search box of both Open Jobs pages, `app/(portal)/open-jobs/page.tsx` (logged in, "View All") and `app/(public)/jobs/page.tsx` (guest, "All Open Jobs"), and the Guest method `recruitment.api.v1.candidate.list_openings` in `hybrowlabs/cn-recruitment` that the first one calls. This is a delta spec for one feature, not an as-built clause of `docs/spec/clauses/`, and it does not use the clause case schema. Customer-neutral: nothing here names a customer; the fields searched are fixed by the API policy, not a setting.

## Current behaviour (before this change)

Described at: Candidate-Portal `main` `9f0e62c466a02ba5868edbb17c258e256936ec0b` (committer date `2026-11-29 16:20:04 +0530`); cn-recruitment `main` `0c130a04169e00a99577e726250b1bfe6cee1422` (committer date `2026-11-30 17:09:35 +0530`).

- Logged in: the box is debounced 400 ms and sent as `search` to `list_openings` with page 1; the server matches the whole term as one substring against every value of the list row, including dates and the evergreen flag (`app/(portal)/open-jobs/page.tsx:209-218`, `lib/services/jobOpeningService.ts:21-23`, `cn-recruitment: recruitment/api/v1/candidate.py:145-148`). A two-word query matches only when the two words are adjacent in the joined row, so `pune backend` finds nothing where `backend pune` might.
- Guest: the box filters in the browser on every keystroke; every whitespace-separated term must appear in title, designation, department, company, location, employment type or hiring type (`app/(public)/jobs/page.tsx:46`, `lib/careers/openings.ts:111-125`).
- Skills were not part of any opening served to either page; the logged-in page split a field the v1 reply never sends (`app/(portal)/open-jobs/page.tsx:249`, `cn-recruitment: recruitment/api/v1/policy.py:16-29`).
- The logged-in page showed "No Open Jobs Found / Try adjusting your filters" for any empty result.

## Decisions

- **Fields searched (confirmed with the ticket text "job title, skills and location text"):** opening id, job title, designation, department, company, branch location, country, state, city, employment type, opening code and skills. Dates, the evergreen flag and the description are not searched, so a date such as `2026-11-20` or the word `true` matches nothing. The opening id is searched, so `2026` matches every id of the form `HR-OPN-2026-nnnn`. Hiring type is searched on the guest page only, because the v1 list does not send it.
- **Skills** are the opening's `custom_skills` table merged with Skill-master names found in its JD, served as `skills: string[]` on `list_openings`, `get_opening` and ranked `match_resume` rows.
- **Matching:** whitespace-split, every term must appear (AND), case-insensitive substring, text capped at 100 characters on the API. Both client matchers (guest `matchesQuery` and ranked `filterMatchRows`) delegate to the shared helper `matchesOpeningSearch` in `lib/careers/openings.ts`, mirroring `recruitment.api.v1.policy.matches_search`.
- **Where it runs:** the logged-in list is paged by the server, so the search is server-side (page reset to 1). The guest list is served whole by `/api/public/openings` (at most 10 pages of 50), so it filters in the browser. The guest box now waits 300 ms after the last keystroke before filtering.
- **Combination with filters and match %:** the search is an AND with whatever other filter narrows the same list (PWHR-3057) and never reorders. The list keeps the order it is given, so the match-% descending order of PWHR-3056 holds under any search, and clearing the box restores the unsearched list in that same order. This holds today because the search is a pure filter over the given order; PWHR-3056 and PWHR-3057 must keep it that way, and each adds its own case when it lands.

## Criteria

<a id="srch-1"></a>
**SRCH-1.** The guest list shows only openings in which every typed word appears in title, designation, department, company, location, employment type, hiring type or a skill, after typing has paused for 300 ms.

<a id="srch-2"></a>
**SRCH-2.** The guest list keeps the order it is given while searching, and clearing the box shows every opening again in that order.

<a id="srch-3"></a>
**SRCH-3.** A search with no hit shows a state naming the typed words, in place of the list; clearing it shows the list again.

<a id="srch-4"></a>
**SRCH-4.** The logged-in list sends the typed text to `list_openings` as `search` 400 ms after the last keystroke, from page 1, and sends none when the box is empty.

<a id="srch-5"></a>
**SRCH-5.** The logged-in list shows the skills of each opening on its card, and a no-hit search shows a state naming the typed text.

<a id="srch-6"></a>
**SRCH-6.** `list_openings(search)` returns the published openings for which every whitespace-separated term appears in id, title, designation, department, location, company, employment type, opening code or a skill; blank or non-text `search` matches all; dates, the evergreen flag and the description are not searched; the total counts the matched set.

<a id="srch-7"></a>
**SRCH-7.** `list_openings` and `get_opening` return `skills`, the opening's `custom_skills` names in table order, read for all listed openings in one query.

<a id="srch-8"></a>
**SRCH-8.** `/api/public/openings` passes `skills` through to the guest page; an opening without skills has `[]`.

## Test map

| Criterion | Test |
|---|---|
| SRCH-1 | `tests/app/(public)/jobs/page.test.tsx`: `filters by title, skill or location only after typing pauses`; `requires every word, across title, skill and location`. `tests/lib/careers-openings.test.ts`: `finds an opening by one of its skills, and by a skill plus a location word` |
| SRCH-2 | `tests/app/(public)/jobs/page.test.tsx`: `keeps the order the list arrives in, and restores every job when the search is cleared` |
| SRCH-3 | `tests/app/(public)/jobs/page.test.tsx`: `shows the no-result state naming the search, then the list again when it is cleared` |
| SRCH-4 | `tests/app/(portal)/open-jobs/page.test.tsx`: `sends the text to the server once typing pauses and goes back to page 1`; `drops the search term when the box is cleared` |
| SRCH-5 | `tests/app/(portal)/open-jobs/page.test.tsx`: `shows the skills of each job and a no-result state naming the search` |
| SRCH-6 | cn-recruitment `recruitment/api/v1/test_policy.py::TestOpeningSearch` (no bench). The Guest method itself is not run in a test that needs a bench: UNVERIFIED |
| SRCH-7 | cn-recruitment `recruitment/api/v1/test_policy.py::TestOpeningSearch::test_skills_are_part_of_the_public_list_fields` (field list only). The query over `Job Requisition Skill` is exercised only by the local run recorded on PWHR-3058: UNVERIFIED in the suite |
| SRCH-8 | `tests/delivery/public-openings-route.test.ts`: `passes the skills of each opening through for the search box`; `tests/lib/careers-v1-adapter.test.ts`: `fromV1Opening skills` |

## Known gaps

- Python (`matches_search`) and TypeScript (`matchesOpeningSearch`, shared by guest `matchesQuery` and ranked `filterMatchRows`) implement the same field list and AND rule; parity is covered by unit tests in both repos, not by a single cross-repo fixture file.
- The guest search runs in the browser, so it only sees what `/api/public/openings` served; that route fetches at most 500 openings.
- Combined-stack regression cases in `tests/lib/resume-match.test.ts` now cover search AND country/state/city AND any selected skill, preserving ranked input order and independently clearing search, location or skills. The Open Jobs page supplies its selected filters to `filterMatchRows`. Actual resume-drop plus filters in a logged-in browser remains UNVERIFIED: an isolated synthetic site and candidate session are required.

## Verification harness maintenance (1 Dec 2026 IST)

The full-suite blockers reported on PWHR-3058 were stale contract tests, not search failures. The feature-flags route test now supplies the `Request` required by the route handler. The dashboard navigation test again checks the current Home and brand links, both of which lead to `/dashboard` and invalidate its query; the Open Jobs link does not invalidate it. No application behavior changed for these harness repairs.

## Combined dependency stack (1 Dec 2026 IST)

Search, filters, parser and resume-match branches are merged together on the PWHR-3058 integration head. Ranked replies include declared and description-derived skills alongside public location identifiers. Filtering never re-sorts or changes match percentages. This integration supersedes isolated-branch assumptions; independent review and QA must use both integrated PR heads, not the earlier individual branch receipts.
