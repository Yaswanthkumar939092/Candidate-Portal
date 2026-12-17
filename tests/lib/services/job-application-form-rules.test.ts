// Spec: JAF-1, JAF-4 (docs/spec/features/job-application-form-fixes.md#jaf-1);
//       JDR-1 (docs/spec/features/job-application-digits-rule.md#jdr-1)
//       MA-1 (docs/spec/features/job-application-minimum-age.md#ma-1)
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

  it("carries the configured digit count", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) =>
      method.endsWith("get_draft") ? {} : [raw({ reference_name: "phone_number", digits: 10 })],
    );
    const { fields } = await jobApplicationService.getJobApplicationForm("job1");
    expect(fields[0]).toMatchObject({ fieldname: "phone_number", digits: 10 });
  });

  it("reads no digit rule as 0, for older servers and the campus form", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) => (method.endsWith("get_draft") ? {} : [raw({})]));
    expect((await jobApplicationService.getJobApplicationForm("job1")).fields[0]).toMatchObject({ digits: 0 });
    (FrappeAPI.get as any).mockResolvedValue([raw({ digits: 6 })]);
    expect((await jobApplicationService.getJobApplicationForm("job1", true, "a@b.c")).fields[0]).toMatchObject({ digits: 6 });
  });

  it("keeps the minimum age rule of the Date of Birth", async () => {
    (FrappeAPI.get as any).mockImplementation(async (method: string) =>
      method.endsWith("get_draft")
        ? {}
        : [raw({ reference_name: "date_of_birth", fieldtype: "Date", minimum_age: 21, max_date: "2005-12-17" })],
    );
    const { fields } = await jobApplicationService.getJobApplicationForm("job1");
    expect(fields[0]).toMatchObject({ fieldname: "date_of_birth", minimum_age: 21, max_date: "2005-12-17" });
  });

  it("keeps it on the campus form too", async () => {
    (FrappeAPI.get as any).mockResolvedValue([raw({ reference_name: "date_of_birth", fieldtype: "Date", minimum_age: 18, max_date: "2008-12-17" })]);
    const { fields } = await jobApplicationService.getJobApplicationForm("job1", true, "a@b.c");
    expect(fields[0]).toMatchObject({ minimum_age: 18, max_date: "2008-12-17" });
  });
});
