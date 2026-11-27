import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { 
  ActionCenterDataService, 
  ActionCenterMyRequestService, 
  CandidateRaiseRequestService,
  RaiseRequestTypeService,
} from "@/lib/services/action-center";
import { FrappeAPI } from "@/lib/frappe-api";

// Mock FrappeAPI
vi.mock("@/lib/frappe-api", () => ({
  FrappeAPI: {
    get: vi.fn(),
    getresourceDocumentData: vi.fn(),
  },
}));

describe("ActionCenter Services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("ActionCenterDataService", () => {
    // Spec: CAND-07-A9.4A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a9-4a)
    it("getActionCenterData calls FrappeAPI.get with correct arguments", async () => {
      const mockResponse = { items: [] };
      (FrappeAPI.get as any).mockResolvedValue(mockResponse);

      const result = await ActionCenterDataService.getActionCenterData("test@example.com");

      expect(result).toEqual(mockResponse);
      expect(FrappeAPI.get).toHaveBeenCalledWith(
        "recruitment.api.action_center.get_action_center_items",
        { candidate_email: "test@example.com" }
      );
    });
  });

  describe("ActionCenterMyRequestService", () => {
    it("reads the signed-in candidate's requests through the named method, without sending an email", async () => {
      (FrappeAPI.get as any).mockResolvedValue({ status: "success", items: [{ name: "CR-1" }] });

      const result = await ActionCenterMyRequestService.getActionCenterMyRequestService(1, 10);

      expect(result).toEqual([{ name: "CR-1" }]);
      expect(FrappeAPI.get).toHaveBeenCalledWith(
        "recruitment.api.candidate_raise_request.get_my_raise_requests",
        { page: "1", limit: "10" }
      );
      expect(FrappeAPI.getresourceDocumentData).not.toHaveBeenCalled();
    });

    it("returns an empty list when the response has no items", async () => {
      (FrappeAPI.get as any).mockResolvedValue({});

      expect(await ActionCenterMyRequestService.getActionCenterMyRequestService(1, 10)).toEqual([]);
    });
  });

  describe("CandidateRaiseRequestService", () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
      fetchMock.mockReset();
      vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("posts one multipart request with the type, description and file, using the session cookie", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ message: { status: "success", name: "CR-2026-00001" } }),
      });
      const file = new File(["%PDF-1.4"], "proof.pdf", { type: "application/pdf" });

      const result = await CandidateRaiseRequestService.createCandidateRaiseRequest({
        request_type: "document",
        description: "Need a letter",
        file,
      });

      expect(result).toEqual({ status: "success", name: "CR-2026-00001" });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("/backend/api/method/recruitment.api.candidate_raise_request.create_raise_request");
      expect(init.method).toBe("POST");
      expect(init.credentials).toBe("include");
      const body = init.body as FormData;
      expect(body.get("request_type")).toBe("document");
      expect(body.get("description")).toBe("Need a letter");
      expect(body.get("file")).toBeInstanceOf(File);
      // The candidate is never named in the request: the server uses the session.
      expect(body.get("candidate_email")).toBeNull();
    });

    it("sends no file part when none was chosen", async () => {
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ message: { status: "success", name: "CR-2" } }) });

      await CandidateRaiseRequestService.createCandidateRaiseRequest({ request_type: "general", description: "Hi" });

      expect((fetchMock.mock.calls[0][1].body as FormData).has("file")).toBe(false);
    });

    it("turns a server refusal into an Error with the server's message", async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        json: async () => ({
          _server_messages: JSON.stringify([JSON.stringify({ message: "Only PDF, PNG or JPEG files can be uploaded." })]),
        }),
      });

      await expect(
        CandidateRaiseRequestService.createCandidateRaiseRequest({ request_type: "general", description: "Hi" })
      ).rejects.toThrow("Only PDF, PNG or JPEG files can be uploaded.");
    });
  });
});


describe("RaiseRequestTypeService", () => {
  beforeEach(() => vi.clearAllMocks());

  // Spec: CAND-07-A9.6B (docs/spec/clauses/07-services-and-hooks.md#cand-07-a9-6b)
  it("reads the enabled request types from the named method and keeps only well-formed ones", async () => {
    (FrappeAPI.get as any).mockResolvedValue({
      status: "success",
      items: [
        { value: "General", label: "General" },
        { value: "Bank Details", label: "" },
        { value: "", label: "Blank" },
        { label: "No value" },
        null,
      ],
    });

    const types = await RaiseRequestTypeService.getRequestTypes();

    expect(FrappeAPI.get).toHaveBeenCalledWith("recruitment.api.candidate_raise_request.get_request_types");
    expect(types).toEqual([
      { value: "General", label: "General" },
      { value: "Bank Details", label: "Bank Details" },
    ]);
  });

  it("throws when the reply carries no item list, and passes a request failure through", async () => {
    (FrappeAPI.get as any).mockResolvedValue({ status: "success" });
    await expect(RaiseRequestTypeService.getRequestTypes()).rejects.toThrow("Request types could not be read.");

    (FrappeAPI.get as any).mockRejectedValue(new Error("Not found"));
    await expect(RaiseRequestTypeService.getRequestTypes()).rejects.toThrow("Not found");
  });
});
