# Feature spec: My Jobs default tab (OPS-1107)

Status: written before the code change was finished and kept in step with it. Scope: `app/(portal)/my-jobs/page.tsx`, the choice of the tab that is open when the page first shows. This is a delta spec for one feature, not an as-built clause of `docs/spec/clauses/`, and it does not use the clause case schema.

Request: if the candidate has no applied jobs and one draft application, the Draft Applications tab opens by default.

Inputs: the `tab` query parameter (TAB-9), the applied-jobs list (`useApplicantStatus`), the drafts list (`useGetAllDrafts`) and the saved-jobs list. No new request is added; the choice reads the results the page already has.

## Criteria

<a id="tab-1"></a>
**TAB-1.** Applied jobs = 0 and drafts >= 1: Draft Applications is the open tab.

<a id="tab-2"></a>
**TAB-2.** Applied jobs >= 1: Applied Jobs is the open tab, whatever the draft count.

<a id="tab-3"></a>
**TAB-3.** Applied jobs = 0 and drafts = 0: Applied Jobs is the open tab and shows its empty state.

<a id="tab-4"></a>
**TAB-4.** The choice is made only once both the applied-jobs and drafts requests have finished loading. While either is loading, Applied Jobs is shown (its loading text), and the page then moves to Draft Applications at most once, without a click.

<a id="tab-5"></a>
**TAB-5.** A tab the candidate clicks stays open. A later load, refetch or change in counts never changes it.

<a id="tab-6"></a>
**TAB-6.** Saved Jobs stays available as a tab but is never chosen automatically.

<a id="tab-7"></a>
**TAB-7.** A failed request is not read as an empty list. If the applied-jobs request failed, the page stays on Applied Jobs, where the error message is shown. If the drafts request failed, drafts count as none and Applied Jobs stays open.

<a id="tab-8"></a>
**TAB-8.** When drafts and saved jobs are switched off (`SAVED_AND_DRAFTS_ENABLED` false) the drafts request is disabled, the drafts count is 0 and Applied Jobs is the open tab, as before.

<a id="tab-9"></a>
**TAB-9.** (OPS-1110) The address `/my-jobs?tab=drafts` opens Draft Applications, whatever the applied-jobs and drafts counts and even while the lists are still loading. It is read from the address on each render, so it needs no extra request. A tab the candidate clicks afterwards stays open (TAB-5). Any other `tab` value, or none, changes nothing. When drafts and saved jobs are switched off (`SAVED_AND_DRAFTS_ENABLED` false) the parameter is ignored. Home's draft alert links here (clause SPEC-CAND-04, A9).

## Test map

| Criterion | Test (`tests/app/(portal)/my-jobs/default-tab.test.tsx`) |
|---|---|
| TAB-1 | opens on Draft Applications when there are no applied jobs and one draft |
| TAB-2 | opens on Applied Jobs when there is an application, even with a draft; ... and no draft |
| TAB-3 | opens on Applied Jobs (empty state) when there are neither applications nor drafts |
| TAB-4 | does not switch to drafts while the applications / drafts are still loading; switches to drafts once loading finishes |
| TAB-5 | keeps the tab the candidate picked when the lists change afterwards; keeps Saved Jobs ... when a refetch brings applications |
| TAB-6 | does not make Saved Jobs the default when there are no applications or drafts |
| TAB-7 | stays on Applied Jobs and shows the error when the applications request fails; ... when the drafts request fails |
| TAB-9 | opens on Draft Applications for ?tab=drafts even when there is an application; ... while the lists are still loading; lets a click beat ?tab=drafts, and ignores any other tab value |
| TAB-8 | not tested in this file (the flag is mocked on). Holds because both hooks are `enabled: !!email` and the page passes `""` when the flag is off; reviewed by reading the code. |

## Known behaviour

A candidate who landed on Draft Applications by default and discards their last draft moves to Applied Jobs, because the default is derived on each render and not stored. This is intended.
