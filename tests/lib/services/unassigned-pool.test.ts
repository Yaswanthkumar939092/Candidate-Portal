import { afterEach, describe, expect, it, vi } from "vitest";
import { unassignedPoolService } from "@/lib/services/unassigned-pool";

afterEach(() => vi.unstubAllGlobals());

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("unassignedPoolService.submitResume", () => {
  it("posts the file with consent=1 as multipart to the backend method", async () => {
    const fetchMock = vi.fn(async () => reply({ message: { success: true, message: "Resume received." } }));
    vi.stubGlobal("fetch", fetchMock);
    await unassignedPoolService.submitResume(new File(["x"], "cv.pdf", { type: "application/pdf" }), true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/backend/api/method/recruitment.api.unassigned_candidate.submit_resume");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    const form = init.body as FormData;
    expect(form.get("consent")).toBe("1");
    expect((form.get("file") as File).name).toBe("cv.pdf");
  });

  it("shows the server's refusal text (a 400 with success false)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply({ message: { success: false, message: "The file is larger than 5 MB." } }, 400)));
    await expect(unassignedPoolService.submitResume(new File(["x"], "cv.pdf"), true)).rejects.toThrow("The file is larger than 5 MB.");
  });

  it("falls back to a plain message when the answer is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
    await expect(unassignedPoolService.submitResume(new File(["x"], "cv.pdf"), true)).rejects.toThrow(
      "We couldn't reach the server. Please try again in a minute.",
    );
  });
});

describe("unassignedPoolService.getConfig", () => {
  it("returns the settings the backend sends", async () => {
    const config = { enabled: true, consent_notice: "n", max_file_mb: 5, allowed_types: ["pdf"] };
    vi.stubGlobal("fetch", vi.fn(async () => reply({ message: config })));
    await expect(unassignedPoolService.getConfig()).resolves.toEqual(config);
  });

  it("throws on a 401 so the page reads it as not available", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply({ exception: "frappe.exceptions.AuthenticationError: Authentication required." }, 401)));
    await expect(unassignedPoolService.getConfig()).rejects.toThrow("Authentication required.");
  });
});
