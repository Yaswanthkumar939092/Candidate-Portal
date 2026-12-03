# Feature spec: "Couldn't find a relevant job" page (PWHR-3059)

Status: delta spec for one feature, not an as-built clause. Backend: cn-recruitment `recruitment.api.unassigned_candidate` (docs/unassigned-candidate-pool.md there). Source: helpdesk 4490, Page 3.

<a id="nrj-1"></a>
**NRJ-1.** `/open-jobs/no-relevant-job` is inside the signed-in portal group. It reads `get_pool_config`; while the request is loading it shows a skeleton, and when it fails or answers `enabled: false` it shows "Page not available" and no upload control (a failed read is never treated as on).

<a id="nrj-2"></a>
**NRJ-2.** The consent notice shown is the one from Recruitment Settings. Submit stays disabled until a file is chosen and the box is ticked.

<a id="nrj-3"></a>
**NRJ-3.** A file whose extension is not in `allowed_types`, or larger than `max_file_mb`, is refused in the browser with a message and is not sent. The server checks the same again.

<a id="nrj-4"></a>
**NRJ-4.** Submit posts multipart `file` and `consent=1` to `submit_resume`. On success the candidate sees "Thank you, we have your resume" and a link back to Open Jobs. A refusal shows the server's message and the form stays.

<a id="nrj-5"></a>
**NRJ-5.** Open Jobs shows a "Share your resume" link to the page only while `enabled` is true.

<a id="nrj-6"></a>
**NRJ-6.** `/backend` forwards `get_pool_config` (GET) and `submit_resume` (POST only). `assign_to_opening` and `parse_profile_resume` are not forwarded.

## Test map

| Criterion | Test |
|---|---|
| NRJ-1 | `tests/app/(portal)/open-jobs/no-relevant-job.test.tsx`: "says the page is not available when the setting is off"; "reads a failed settings request as not available, never as on" |
| NRJ-2 | same file: "shows the consent notice from settings and keeps Submit disabled..." |
| NRJ-3 | same file: "refuses a file type..."; "refuses a file above the configured size" |
| NRJ-4 | same file: "submits the file with consent..."; "shows the server's refusal..."; `tests/lib/services/unassigned-pool.test.ts` |
| NRJ-5 | same file, "Open Jobs link" |
| NRJ-6 | `tests/delivery/proxy.test.ts` (read, write-by-POST, refuse GET/PUT/DELETE, deny neighbours) |
