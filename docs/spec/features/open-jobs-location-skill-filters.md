# Feature spec: Open Jobs location and Role / Skills filters (PWHR-3057)

Status: written with the code change. Scope: the Open Jobs page `app/(portal)/open-jobs/page.tsx` (View All tab), `components/jobs/open-jobs-filters.tsx`, `lib/careers/open-job-filters.ts`, `lib/services/jobOpeningService.ts`, `lib/hooks/useJobOpening.ts`. This is a delta spec for one feature, not an as-built clause of `docs/spec/clauses/`, and it does not use the clause case schema. The server side (master data, derivation of skills, rules) is described in cn-recruitment `docs/open-jobs-location-skill-filters.md`.

Request (ticket 4490, page 2.2): Location is a cascading Country -> State -> City filter from master data; Role / Skills is a multi-select whose choices come from the job descriptions; both combine with the search box and with the match-% order.

Backend methods used (both guest GET, added to the `/backend` allowlist in `app/backend/[...path]/route.ts`): `recruitment.api.v1.candidate.get_open_job_filters` for the choices, and `list_openings` with `country`, `state`, `city`, `skills` (JSON array).

## Criteria

<a id="ojf-1"></a>
**OJF-1.** A choice is never typed or hardcoded in the portal: Country, State, City and Skills options all come from `get_open_job_filters`.

<a id="ojf-2"></a>
**OJF-2.** The page draws a filter only when the site has it on (`location_enabled`, `skills_enabled`). With both off nothing is drawn and the request carries no filter.

<a id="ojf-3"></a>
**OJF-3.** State is disabled until a Country is chosen, City until a State is. Choosing a Country clears State and City; choosing a State clears City. The States are requested for the chosen Country and the Cities for the chosen State.

<a id="ojf-4"></a>
**OJF-4.** The chosen levels are sent to `list_openings` (only the levels chosen); skills go as a JSON array. The list is the server's answer, so it is already narrowed.

<a id="ojf-5"></a>
**OJF-5.** Role / Skills accepts several skills at once, in the order chosen; ticking a ticked skill removes it. An opening passes with any chosen skill (server rule).

<a id="ojf-6"></a>
**OJF-6.** A job card's skills are the opening's `skills` from the server; the old `skills_required` text is used only when `skills` is empty.

<a id="ojf-7"></a>
**OJF-7.** Switching a filter off on the server removes it from the page without a code change.

<a id="ojf-8"></a>
**OJF-8.** "Clear filters" shows only while a filter is chosen and clears them all, leaving the search text.

<a id="ojf-9"></a>
**OJF-9.** A filter change returns the list to page 1 and keeps the search text, so search AND filters apply together. A resume match order (PWHR-3056) is applied by the match feature on top of this list; this change does not alter ordering.

<a id="ojf-10"></a>
**OJF-10.** After a resume is dropped the filter bar stays drawn and keeps cascading: choosing a Country, State or City still loads the narrowed choices (the previous choices stay on screen while they load), the ranked list is narrowed in match order, and "Clear filters" restores the full ranked list.

## Test map

| Criterion | Test |
|---|---|
| OJF-3 | `tests/lib/careers/open-job-filters.test.ts` (`changing the country clears state and city`, `changing the state clears the city and keeps the country`); `tests/components/jobs/open-jobs-filters.test.tsx` (`keeps State disabled until a country is chosen and City until a state is`, `choosing a country reports it and drops the lower levels`); `tests/lib/services/jobOpeningService.test.ts` (`getOpenJobFilters passes the chosen country and state ...`) |
| OJF-4 | `tests/lib/services/jobOpeningService.test.ts` (`getJobOpening sends only the chosen location levels ...`); `tests/app/(portal)/open-jobs/page.test.tsx` (`passes the chosen location to the list ...`) |
| OJF-5 | `tests/lib/careers/open-job-filters.test.ts` (`selects several skills in the order chosen ...`); `tests/components/jobs/open-jobs-filters.test.tsx` (`multi-select: ticking a second skill keeps the first`) |
| OJF-7 | `tests/components/jobs/open-jobs-filters.test.tsx` (`draws only the filters the site switched on ...`) |
| OJF-8 | `tests/components/jobs/open-jobs-filters.test.tsx` (`Clear filters appears only with a filter chosen ...`) |
| OJF-9 | `tests/app/(portal)/open-jobs/page.test.tsx` (`starts the list again and keeps the search text ...`) |
| OJF-10 | `tests/app/(portal)/open-jobs/page.test.tsx` (`keeps the filter bar mounted and cascading Country -> State -> City after a resume drop ...`); `tests/lib/hooks/useJobOpening.test.tsx` (`keeps previous filter options on screen while choices for a new Country or State load`) |
| OJF-1, OJF-2, OJF-6 | Held by construction (no option list in the portal; the component returns null when both flags are off, covered by OJF-7; the card fallback is one expression in the page). Not separately tested. |

## Known behaviour

- The Smart Career Match tab is a different tab and is not filtered.
- The choices are those of the published openings, not of the current search text; a search can therefore narrow to zero results under a chosen filter. The empty state is shown.
