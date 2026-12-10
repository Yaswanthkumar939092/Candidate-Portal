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

### Ranked list layout (match rows)

Added with the "Open positions" match layout (helpdesk mock-up `Open Jobs – Resume Match.html`). Presentation only: the order, the percentages, `show` and the matched skills all come from `match_resume` as before; nothing is computed in the browser. The plain list (no resume) keeps its card grid.

<a id="rm-10"></a>
**RM-10.** With a resume matched, the jobs are full-width rows, one per line: title, info chips and skills on the left; the match block and "View Details" on the right. On a narrow screen the right side drops under the left.

<a id="rm-11"></a>
**RM-11.** A row whose percentage is shown (RM-3) has a match block: the percentage in large type, the words "match with resume", and a bar filled to that percentage (exposed as a progress bar with its value). The colour follows the percentage: 50 and above high, 25 to 49 medium, under 25 low. A row the server marks `show: false` has no block and keeps its place.

<a id="rm-12"></a>
**RM-12.** The server's first-ranked job is marked "Best match" with a highlighted border, when its percentage is shown and above 0. The mark belongs to that job: a search that hides it moves the mark to no other row, and no row is marked when nothing scored.

<a id="rm-13"></a>
**RM-13.** On a matched row, each skill the server lists in `matched_skills` is highlighted with a tick and announced as matched; the job's other skills are plain. Skills compare without regard to case.

<a id="rm-14"></a>
**RM-14.** Next to the search box the ranked list shows how many jobs it holds after search and filters ("1 job", "6 jobs"). The matched resume panel names the file in bold with a document icon, says the jobs are ranked by the resume, and offers "Clear resume".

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
| RM-10 | `tests/app/(portal)/open-jobs/page.test.tsx`, block "match rows": lays the ranked jobs out as one row per line and keeps the plain list a grid |
| RM-11 | same block: shows a match bar at the percentage, coloured by tier; shows no match block for a row under the minimum; `tests/lib/resume-match.test.ts` matchTier |
| RM-12 | same block: marks only the first-ranked job as the best match; marks no job when nothing scored; a search that hides the best match marks no other row; `tests/lib/resume-match.test.ts` bestMatchId |
| RM-13 | same block: highlights the skills the server matched, ignoring case; `tests/lib/resume-match.test.ts` matchRowToJob matched skills |
| RM-14 | same block: counts the ranked jobs after a search; names the matched file in the resume panel |

Service: `tests/lib/services/resumeMatch.test.ts` (config read, multipart POST with credentials, server message surfaced). Proxy allowlist: `tests/delivery/proxy.test.ts` (`get_match_config` read, `match_resume` POST only).

## Known gaps

- No browser run in this change: see the PR for the local run evidence, or UNVERIFIED.
- Statutory claims: none.
