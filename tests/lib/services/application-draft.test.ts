import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/frappe-api", () => ({
  FrappeAPI: { get: vi.fn(), post: vi.fn() },
}));

import { FrappeAPI } from "@/lib/frappe-api";
import { jobApplicationService } from "@/lib/services/jobOpeningService";
import { toDraftFormData } from "@/lib/utils/draftPayload";

// A Draft Job Applicant is kept as the candidate fills the form, and read back to pre-fill it (OPS-1098).
describe("application draft", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saveDraft posts the opening and the entered values to the candidate API", async () => {
    (FrappeAPI.post as any).mockResolvedValue({ status: "saved" });
    const res = await jobApplicationService.saveDraft({ job_opening: "JO 1", form_data: { applicant_name: "A" } });
    expect(res).toEqual({ status: "saved" });
    expect(FrappeAPI.post).toHaveBeenCalledWith("recruitment.api.v1.candidate.save_draft", {
      job_opening: "JO 1",
      form_data: { applicant_name: "A" },
    });
  });

  it("the form opens with the values saved for the opening", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) =>
      method.endsWith("get_draft")
        ? { values: { applicant_name: "Laxman" } }
        : [
            { reference_name: "applicant_name", display_name: "Name", fieldtype: "Data", reqd: 1, section: "S" },
            { reference_name: "phone_number", display_name: "Phone", fieldtype: "Data", reqd: 0, section: "S" },
          ],
    );
    const { fields } = await jobApplicationService.getJobApplicationForm("JO 1");
    expect(FrappeAPI.get).toHaveBeenCalledWith("recruitment.api.v1.candidate.get_draft", { opening: "JO 1" });
    expect(fields.find((f: any) => f.fieldname === "applicant_name").value).toBe("Laxman");
    expect(fields.find((f: any) => f.fieldname === "phone_number").value).toBeUndefined();
  });

  it("the form still opens when the saved values cannot be read", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) => {
      if (method.endsWith("get_draft")) throw new Error("down");
      return [{ reference_name: "applicant_name", display_name: "Name", fieldtype: "Data", reqd: 1, section: "S" }];
    });
    const { fields } = await jobApplicationService.getJobApplicationForm("JO 1");
    expect(fields).toHaveLength(1);
  });

  it("a campus invite reads no draft", async () => {
    (FrappeAPI.get as any).mockResolvedValue([]);
    await jobApplicationService.getJobApplicationForm("JO 1", true, "a@b.c", "invite");
    expect(FrappeAPI.get).not.toHaveBeenCalledWith("recruitment.api.v1.candidate.get_draft", expect.anything());
  });

  it("toDraftFormData sends empty values as null and CTC as numbers", () => {
    expect(
      toDraftFormData({ a: "x", b: "", c: undefined, custom_current_ctc: "12,00,000", custom_expected_ctc: "", t: [{ k: 1 }] }),
    ).toEqual({ a: "x", b: null, c: null, custom_current_ctc: 1200000, custom_expected_ctc: null, t: [{ k: 1 }] });
  });
});
