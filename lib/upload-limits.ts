// Upload size limit and upload error messages for every portal upload.
// Spec: docs/spec/features/upload-size-and-errors.md
//
// Every upload goes through the /backend proxy, a Vercel function. Vercel refuses a request body
// over 4.5 MB before it reaches the server (measured 18 Dec 2026: 4,400,000 bytes passed,
// 4,500,000 were refused with 413 FUNCTION_PAYLOAD_TOO_LARGE). 4 MB leaves room for the form
// fields sent with the file.

import { frappeErrorMessage } from "./frappe-error";

export const MAX_UPLOAD_MB = 4;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/** The limit to show and enforce: the server's own limit when smaller, else 4 MB (UL-2). */
export function uploadLimitMb(serverMb?: number): number {
  return typeof serverMb === "number" && Number.isFinite(serverMb) && serverMb > 0
    ? Math.min(serverMb, MAX_UPLOAD_MB)
    : MAX_UPLOAD_MB;
}

export function tooLargeMessage(limitMb: number = MAX_UPLOAD_MB): string {
  return `This file is larger than ${limitMb} MB. Please upload a smaller file.`;
}

/** The message refusing `file`, or null when it may be sent (UL-1). */
export function uploadSizeError(file: File, serverMb?: number): string | null {
  const limit = uploadLimitMb(serverMb);
  return file.size > limit * 1024 * 1024 ? tooLargeMessage(limit) : null;
}

/** Throws the size message before any network call when `file` is over the limit (UL-1). */
export function assertUploadSize(file: File, serverMb?: number): void {
  const error = uploadSizeError(file, serverMb);
  if (error) throw new Error(error);
}

const UNREACHABLE = "We couldn't reach the server. Please try again in a minute.";
const TIMED_OUT = "The server took too long to answer. Please try again in a minute.";

/**
 * The message for a failed upload (UL-4). The server's own message always wins. Without one, the
 * status says what stopped the upload before the server could answer it: the size (413), no
 * answer (502, 503) or no answer in time (504). Anything else keeps the screen's fallback.
 */
export function uploadFailureMessage(status: number, body: unknown, fallback: string): string {
  const fromServer = frappeErrorMessage(body, "");
  if (fromServer) return fromServer;
  if (status === 413) return tooLargeMessage();
  if (status === 502 || status === 503) return UNREACHABLE;
  if (status === 504) return TIMED_OUT;
  return fallback;
}
