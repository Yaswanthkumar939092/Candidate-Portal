# Upload size limit and upload error messages

Status: delta spec, written with the code change.

**Source:** UAT check on 18 December 2026, through https://candidate-portal-alpha.vercel.app.
- Every upload goes through the portal's `/backend` proxy, which is a Vercel function. Vercel refuses a request body over 4.5 MB before it reaches the server. Measured: a 4,400,000-byte upload reached the server; 4,500,000 bytes and above were refused with `413 FUNCTION_PAYLOAD_TOO_LARGE`, a plain-text body.
- The portal said "up to 5 MB" (and "10 MB" in one component). A file between about 4.3 and 5 MB was sent and then failed.
- The refusal is not a Frappe reply, so the portal showed its fallback ("We could not read that resume. Please try again.", "Upload failed. Please try again."). The same happened for a gateway 502 or 504 (HTML bodies) and for the proxy's own `{"error":"Backend request failed"}`.

## Design
- **One limit for the whole portal: 4 MB** (`MAX_UPLOAD_MB` in `lib/upload-limits.ts`), which leaves room for the form fields around the file. Where the server sets a smaller limit (Open Jobs resume match `max_mb`, the "share your resume" page `max_file_mb`), the smaller limit is shown and enforced. A server limit above 4 MB is shown as 4 MB, because a larger file cannot get through.
- **Checked before sending.** Every upload function refuses a larger file before any network call, with "This file is larger than {limit} MB. Please upload a smaller file." Screens that already check the size use the same limit and words.
- **Help texts show the real limit.** No upload says "5MB" or "10MB" any more.
- **A message for the real reason** when the server did not answer the upload itself:

  | What happened | Message |
  |---|---|
  | The server answered with its own message (Frappe `_server_messages` or `exception`) | That message, as before |
  | 413 (Vercel or the gateway refused the size) | This file is larger than 4 MB. Please upload a smaller file. |
  | 502 or 503 (no answer from the server, or the proxy could not reach it) | We couldn't reach the server. Please try again in a minute. |
  | 504 (the server or the proxy ran out of time) | The server took too long to answer. Please try again in a minute. |
  | Anything else | The screen's own fallback, as before |

- **Signature image: 3 MB.** The offer signature is sent as text (base64), which is a third larger than the image, so a 3 MB image is about 4 MB on the wire.
- **Proxy time limit: 60 seconds** (`maxDuration` on `app/backend/[...path]/route.ts`). The server answers a resume match within its own 60-second limit; the proxy must not cut it off earlier on plans with a shorter default.

### Uploads covered
Open Jobs resume match, the "share your resume" page, careers application attachments (form and table rows), pre-offer form attachments, onboarding documents, the direct applicant form, the Action Center request attachment, the offer signature image, and the shared upload (`FrappeAPI.uploadFile`).

## Acceptance criteria and tests

| AC | Behaviour | Test |
|---|---|---|
| UL-1 | A file over the limit is refused before any network call, with the size message; a file at the limit is sent | `tests/lib/upload-limits.test.ts`, each service test |
| UL-2 | The effective limit is the smaller of the server's and 4 MB; a missing or zero server limit gives 4 MB | `tests/lib/upload-limits.test.ts`, `tests/lib/resume-match.test.ts`, `tests/app/(portal)/open-jobs/no-relevant-job.test.tsx` |
| UL-3 | Help texts name the real limit | component tests for each upload |
| UL-4 | 413 / 502 / 503 / 504 without a server message give the messages above; a server message wins; other statuses keep the fallback | `tests/lib/upload-limits.test.ts`, `tests/lib/services/resumeMatch.test.ts`, `tests/lib/services/upload-errors.test.ts` |
| UL-5 | A signature image over 3 MB is refused with "The image is larger than 3 MB. Please choose a smaller one." | `tests/components/job-offer/signature-capture.test.tsx` |
| UL-6 | The proxy route exports `maxDuration = 60` | `tests/delivery/proxy.test.ts` |
