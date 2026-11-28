import { describe, it, expect, vi, beforeEach } from "vitest";
import { uploadApplicationFile, uploadPreOfferFile } from "@/lib/services/careers-upload";

const fetchMock = vi.fn();

function reply(status: number, body: unknown) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);
}

describe("uploadApplicationFile", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  // Spec: CAND-07-A12.1A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-1a)
  // Characterization: pins current behaviour, not endorsed.
  it("posts the file and its field to the careers upload method with the session cookie", async () => {
    fetchMock.mockReturnValue(
      reply(200, { message: { success: true, data: { file_url: "/private/files/cv.pdf", file_name: "cv.pdf" } } }),
    );
    const res = await uploadApplicationFile(new File(["x"], "cv.pdf"), "resume_attachment", "EVERGREEN-TEST");
    expect(res.file_url).toBe("/private/files/cv.pdf");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("recruitment.api.channels.careers.upload_application_file");
    expect(url).not.toMatch(/\/api\/method\/upload_file/);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    const body = init.body as FormData;
    expect(body.get("fieldname")).toBe("resume_attachment");
    expect(body.get("job_opening")).toBe("EVERGREEN-TEST");
    expect((body.get("file") as File).name).toBe("cv.pdf");
  });

  // Spec: CAND-07-A12.1B (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-1b)
  // Characterization: pins current behaviour, not endorsed.
  it("shows the server's reason when the file is refused", async () => {
    fetchMock.mockReturnValue(
      reply(400, { message: { success: false, message: "Unsupported file type. Allowed: .doc, .pdf.", data: null } }),
    );
    await expect(uploadApplicationFile(new File(["x"], "cv.exe"), "resume_attachment")).rejects.toThrow(
      "Unsupported file type",
    );
  });

  // Spec: CAND-07-A12.1C (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-1c)
  // Characterization: pins current behaviour, not endorsed.
  it("falls back to a generic message when the response is not JSON", async () => {
    fetchMock.mockReturnValue(Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("x")) } as Response));
    await expect(uploadApplicationFile(new File(["x"], "cv.pdf"), "resume_attachment")).rejects.toThrow();
  });

  // Spec: CAND-07-A12.1D (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-1d)
  // Characterization: pins current behaviour, not endorsed.
  it("posts the pre-offer file with the applicant to the pre-offer upload method, not the generic one", async () => {
    fetchMock.mockReturnValue(
      reply(200, { message: { success: true, data: { file_url: "/private/files/pan.pdf", file_name: "pan.pdf" } } }),
    );
    const res = await uploadPreOfferFile(new File(["x"], "pan.pdf"), "custom_pancard_", "HR-APP-TEST-1");
    expect(res.file_url).toBe("/private/files/pan.pdf");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("recruitment.api.channels.pre_offer.upload_pre_offer_file");
    expect(url).not.toMatch(/\/api\/method\/upload_file/);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    const body = init.body as FormData;
    expect(body.get("job_applicant")).toBe("HR-APP-TEST-1");
    expect(body.get("fieldname")).toBe("custom_pancard_");
    expect((body.get("file") as File).name).toBe("pan.pdf");
  });
});