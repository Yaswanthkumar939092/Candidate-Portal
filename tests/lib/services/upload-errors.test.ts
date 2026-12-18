// Spec: docs/spec/features/upload-size-and-errors.md (UL-1, UL-4), for every portal upload.
import { afterEach, describe, expect, it, vi } from "vitest";
import { resumeMatchService } from "@/lib/services/resumeMatch";
import { unassignedPoolService } from "@/lib/services/unassigned-pool";
import { uploadMyOnboardingFile } from "@/lib/services/onboarding-files";
import { CandidateRaiseRequestService } from "@/lib/services/action-center";
import { uploadApplicationFile, uploadPreOfferFile } from "@/lib/services/careers-upload";
import { directApplicantFormService } from "@/lib/services/direct-applicant-form";
import { FrappeAPI } from "@/lib/frappe-api";

const MB = 1024 * 1024;
const big = () => new File([new Uint8Array(4 * MB + 1)], "resume.pdf");
const small = () => new File(["x"], "resume.pdf");

const uploads: Array<[string, (file: File) => Promise<unknown>]> = [
  ["resume match", (file) => resumeMatchService.match(file)],
  ["share your resume", (file) => unassignedPoolService.submitResume(file, true)],
  ["onboarding document", (file) => uploadMyOnboardingFile(file, "aadhaar")],
  [
    "request attachment",
    (file) => CandidateRaiseRequestService.createCandidateRaiseRequest({ request_type: "Other", description: "d", file }),
  ],
  ["careers attachment", (file) => uploadApplicationFile(file, "resume_attachment", "JO-1")],
  ["pre-offer attachment", (file) => uploadPreOfferFile(file, "pan_card", "APP-1")],
  ["direct applicant form", (file) => directApplicantFormService.uploadFile({ request: "FR-1" }, "resume", file)],
  ["shared upload", (file) => FrappeAPI.uploadFile(file)],
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(uploads)("%s", (_name, upload) => {
  it("refuses a file over 4 MB before any network call (UL-1)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(upload(big())).rejects.toThrow("This file is larger than 4 MB. Please upload a smaller file.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says the file is too large when Vercel refuses it (413, plain text)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE", { status: 413 })),
    );
    await expect(upload(small())).rejects.toThrow("This file is larger than 4 MB. Please upload a smaller file.");
  });

  it("says the server could not be reached on a gateway 502", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 502 })));
    await expect(upload(small())).rejects.toThrow("We couldn't reach the server. Please try again in a minute.");
  });

  it("says the server took too long on a 504", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("FUNCTION_INVOCATION_TIMEOUT", { status: 504 })));
    await expect(upload(small())).rejects.toThrow("The server took too long to answer. Please try again in a minute.");
  });
});
