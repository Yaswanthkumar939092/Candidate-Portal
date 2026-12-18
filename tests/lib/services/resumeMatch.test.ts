import { afterEach, describe, expect, it, vi } from "vitest";
import { resumeMatchService } from "@/lib/services/resumeMatch";
import { FrappeAPI } from "@/lib/frappe-api";

vi.mock("@/lib/frappe-api", () => ({ FrappeAPI: { get: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("resumeMatchService.getConfig", () => {
  it("reads the config from the resume_match method", async () => {
    vi.mocked(FrappeAPI.get).mockResolvedValue({ enabled: true, accepted_extensions: ["pdf", 7], max_mb: 5, min_percent: 30 });
    expect(await resumeMatchService.getConfig()).toEqual({ enabled: true, accepted_extensions: ["pdf"], max_mb: 5, min_percent: 30 });
    expect(FrappeAPI.get).toHaveBeenCalledWith("recruitment.api.resume_match.get_match_config", {});
  });

  it("is off when the server says so or answers with anything else", async () => {
    for (const answer of [{ enabled: false }, null, "x", {}]) {
      vi.mocked(FrappeAPI.get).mockResolvedValue(answer);
      expect(await resumeMatchService.getConfig()).toEqual({ enabled: false });
    }
  });
});

describe("resumeMatchService.match", () => {
  const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it("posts the file as multipart with the session cookie and returns the ranked openings", async () => {
    const fetchMock = reply(200, { message: { openings: [{ name: "A" }], missing: ["mobile"], total: 1 } });
    vi.stubGlobal("fetch", fetchMock);
    const out = await resumeMatchService.match(new File(["x"], "cv.pdf"));
    expect(out).toEqual({ openings: [{ name: "A" }], missing: ["mobile"], total: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/backend/api/method/recruitment.api.resume_match.match_resume");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("throws the server's own message when the resume is refused", async () => {
    vi.stubGlobal(
      "fetch",
      reply(422, { _server_messages: JSON.stringify([JSON.stringify({ message: "No readable text was found in the resume." })]) }),
    );
    await expect(resumeMatchService.match(new File(["x"], "cv.pdf"))).rejects.toThrow("No readable text was found in the resume.");
  });

  it("names the cause when a gateway answers instead of the server (UL-4)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })));
    await expect(resumeMatchService.match(new File(["x"], "cv.pdf"))).rejects.toThrow(
      "We couldn't reach the server. Please try again in a minute.",
    );
  });

  it("keeps the plain fallback for an unreadable reply with no known cause", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 500 })));
    await expect(resumeMatchService.match(new File(["x"], "cv.pdf"))).rejects.toThrow("We could not read that resume. Please try again.");
  });
});
