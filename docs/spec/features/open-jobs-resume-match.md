# Feature spec: Open Jobs resume drop and match % (PWHR-3056)

Status: delta spec for one feature, written with the code change; not an as-built clause of `docs/spec/clauses/` and it does not use the clause case schema. Source: helpdesk ticket 4490, Page 2 section 2.1 (parent PWHR-3054). Backend and formula: `cn-recruitment` `docs/resume-job-match.md`, `recruitment.api.resume_match`.

Replaces: the Smart Career Match tab on Open Jobs and `POST /api/parse-resume` (a client-side keyword guess that never produced a result: `analyze` ended with `onAnalysisComplete?.([])`). Described at `develop` `9f0e62c` (`components/jobs/smart-career-match.tsx:84-102`).

## Criteria

<a id="rm-1"></a>
**RM-1.** Open Jobs shows the job list by default with the resume drop above it on the same page; there is no tab. The drop is rendered only when `get_match_config` answers `enabled: true`, which needs Recruitment Settings > Resume Job Match on and the parser engine Docling. Off: the page is the plain list.

<a id="rm-2"></a>
**RM-2.** Dropping or picking a resume checks type and size in the browser against the server's `accepted_extensions` and `max_mb`, then posts it to `match_resume`. A refused file shows a message and the list stays as it was.

<a id="rm-3"></a>
**RM-3.** On success the list shows every open job in the server's order: match % descending, ties in the usual careers order. The portal does not re-sort. Each card shows its percentage; one the server marks `show: false` (under the minimum) keeps its place with no percentage.

<a id="rm-4"></a>
**RM-4.** The search box narrows the ranked list (title, designation, department, location, company, skills; every word must match) without changing the order. Pages of 6 are cut from the ranked list.

<a id="rm-5"></a>
**RM-5.** "Clear resume" restores the plain server-paged list in the default order with no percentages, and drops the ranking from memory.

<a id="rm-6"></a>
**RM-6.** When the resume cannot be read the server's fixed message is shown and the plain list stays. Fields the parser could not read (`missing`) are named under the summary, so a low match is explained.

<a id="rm-7"></a>
**RM-7.** The resume is not stored by this step; the page says so. It is stored only if the candidate applies and uploads it on the application form.

<a id="rm-8"></a>
**RM-8.** A resume dropped on the public pages before login (`?tab=smart-match` after login) is taken out of IndexedDB once on arrival. It is matched only when RM-1's config is enabled; otherwise it is discarded (OPS-1018).

<a id="rm-9"></a>
**RM-9.** Bookmarking is not offered on ranked cards (the ranked rows carry no saved state); it returns with the plain list.

## Test map

| Criterion | Test |
|---|---|
| RM-1 | `tests/app/(portal)/open-jobs/page.test.tsx`: shows no resume drop and no percentages while resume matching is off |
| RM-2 | same file: refuses a file type the server does not accept without calling the server; `tests/lib/resume-match.test.ts` resume file checks |
| RM-3 | same file: lists the jobs in the server's match order...; withholds a percentage the server marks as under the minimum... |
| RM-4 | same file: narrows the ranked list with the search box without changing the order; `tests/lib/resume-match.test.ts` filterMatchRows |
| RM-5 | same file: clearing the resume restores the default list and hides the percentages |
| RM-6 | same file: shows the server's message...; tells the candidate which fields could not be read |
| RM-7 | Not tested here: holds because the backend parses in a temp file (`tests/` backend: `recruitment/api/test_resume_match.py` patches `_parse`; the deletion is in `_parse`'s `finally`). Reviewed by reading the code. |
| RM-8 | same file, block "resume parked on the public page": takes a resume parked ... out of storage...; does not touch the parked resume on a plain visit; matches the parked resume once when resume matching is on |
| RM-9 | Not tested: follows from `onBookmark` being unset when ranked (`app/(portal)/open-jobs/page.tsx`). |

Service: `tests/lib/services/resumeMatch.test.ts` (config read, multipart POST with credentials, server message surfaced). Proxy allowlist: `tests/delivery/proxy.test.ts` (`get_match_config` read, `match_resume` POST only).

## Known gaps

- No browser run in this change: see the PR for the local run evidence, or UNVERIFIED.
- Statutory claims: none.
