// Spec: JAF-1, JAF-4 (docs/spec/features/job-application-form-fixes.md#jaf-1)
// The field list carries the value rules configured in Job Applicant Profile Settings.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { jobApplicationService } from "@/lib/services/jobOpeningService";
import { FrappeAPI } from "@/lib/frappe-api";

vi.mock("@/lib/frappe-api", () => ({ FrappeAPI: { get: vi.fn(), post: vi.fn() } }));

const raw = (over: Record<string, unknown>) => ({
  reference_name: "f", display_name: "F", fieldtype: "Data", options: "", reqd: 0, section: "S", ...over,
});

describe("value rules on the application form fields", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the configured minimum and mask", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) =>
      method.endsWith("get_draft") ? {} : [raw({ reference_name: "custom_current_ctc", min_value: 100000, mask: 1 })],
    );
    const { fields } = await jobApplicationService.getJobApplicationForm("job1");
    expect(fields[0]).toMatchObject({ fieldname: "custom_current_ctc", min_value: 100000, mask: 1 });
  });

  it("reads no rule as none, for older servers that do not send the keys", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) => (method.endsWith("get_draft") ? {} : [raw({})]));
    const { fields } = await jobApplicationService.getJobApplicationForm("job1");
    expect(fields[0]).toMatchObject({ min_value: 0, mask: 0 });
  });

  it("carries them on the campus form too", async () => {
    (FrappeAPI.get as any).mockResolvedValue([raw({ min_value: 5, mask: 1 })]);
    const { fields } = await jobApplicationService.getJobApplicationForm("job1", true, "a@b.c");
    expect(fields[0]).toMatchObject({ min_value: 5, mask: 1 });
  });
});
