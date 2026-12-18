// Spec: docs/spec/features/upload-size-and-errors.md (UL-1, UL-2, UL-4)
import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  assertUploadSize,
  tooLargeMessage,
  uploadFailureMessage,
  uploadLimitMb,
  uploadSizeError,
} from "@/lib/upload-limits";

const MB = 1024 * 1024;
const fileOf = (bytes: number) => new File([new Uint8Array(bytes)], "resume.pdf");
const frappeMessage = (text: string) => ({ _server_messages: JSON.stringify([JSON.stringify({ message: text })]) });

describe("upload limit (UL-1, UL-2)", () => {
  it("is 4 MB, under the 4.5 MB Vercel refuses", () => {
    expect(MAX_UPLOAD_MB).toBe(4);
    expect(MAX_UPLOAD_BYTES).toBe(4 * MB);
  });

  it("is the smaller of the server's limit and 4 MB", () => {
    expect(uploadLimitMb()).toBe(4);
    expect(uploadLimitMb(0)).toBe(4);
    expect(uploadLimitMb(5)).toBe(4);
    expect(uploadLimitMb(10)).toBe(4);
    expect(uploadLimitMb(2)).toBe(2);
    expect(uploadLimitMb(1.5)).toBe(1.5);
    expect(uploadLimitMb(Number.NaN)).toBe(4);
  });

  it("refuses a larger file with the size message and passes one at the limit", () => {
    expect(uploadSizeError(fileOf(4 * MB))).toBeNull();
    expect(uploadSizeError(fileOf(4 * MB + 1))).toBe("This file is larger than 4 MB. Please upload a smaller file.");
    expect(uploadSizeError(fileOf(2 * MB + 1), 2)).toBe("This file is larger than 2 MB. Please upload a smaller file.");
    expect(uploadSizeError(fileOf(4 * MB + 1), 5)).toBe(tooLargeMessage(4));
    expect(() => assertUploadSize(fileOf(5 * MB))).toThrow("This file is larger than 4 MB. Please upload a smaller file.");
    expect(() => assertUploadSize(fileOf(10))).not.toThrow();
  });
});

describe("uploadFailureMessage (UL-4)", () => {
  const fallback = "Upload failed. Please try again.";

  it("names the cause when the server did not answer the upload itself", () => {
    expect(uploadFailureMessage(413, {}, fallback)).toBe("This file is larger than 4 MB. Please upload a smaller file.");
    expect(uploadFailureMessage(502, {}, fallback)).toBe("We couldn't reach the server. Please try again in a minute.");
    expect(uploadFailureMessage(503, {}, fallback)).toBe("We couldn't reach the server. Please try again in a minute.");
    expect(uploadFailureMessage(502, { error: "Backend request failed" }, fallback)).toBe(
      "We couldn't reach the server. Please try again in a minute.",
    );
    expect(uploadFailureMessage(504, {}, fallback)).toBe("The server took too long to answer. Please try again in a minute.");
  });

  it("keeps the server's own message whatever the status", () => {
    expect(uploadFailureMessage(422, frappeMessage("This looks like a scanned resume."), fallback)).toBe(
      "This looks like a scanned resume.",
    );
    expect(uploadFailureMessage(413, frappeMessage("The resume is larger than 2 MB."), fallback)).toBe(
      "The resume is larger than 2 MB.",
    );
    expect(uploadFailureMessage(504, frappeMessage("Reading your resume took too long."), fallback)).toBe(
      "Reading your resume took too long.",
    );
  });

  it("keeps the screen's fallback for other statuses with no message", () => {
    expect(uploadFailureMessage(500, {}, fallback)).toBe(fallback);
    expect(uploadFailureMessage(400, null, fallback)).toBe(fallback);
  });
});
