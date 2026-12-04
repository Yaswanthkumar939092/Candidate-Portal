// Spec: JAF-8 (docs/spec/features/job-application-form-fixes.md#jaf-8)
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
vi.mock("@/lib/frappe-api", () => ({ FrappeAPI: { get: (...a: unknown[]) => get(...a), post: vi.fn() } }));

import { jobApplicationService } from "@/lib/services/jobOpeningService";

describe("jobApplicationService.getApplyEligibility", () => {
  beforeEach(() => get.mockReset());

  it("asks careers.get_apply_eligibility and passes the restriction through", async () => {
    get.mockResolvedValue({ can_apply: false, reason: "joined", message: "You have already joined the organization." });
    await expect(jobApplicationService.getApplyEligibility()).resolves.toEqual({
      can_apply: false,
      reason: "joined",
      message: "You have already joined the organization.",
    });
    expect(get).toHaveBeenCalledWith("recruitment.api.channels.careers.get_apply_eligibility", {});
  });

  it("treats a reply without can_apply=false as allowed", async () => {
    get.mockResolvedValue(undefined);
    await expect(jobApplicationService.getApplyEligibility()).resolves.toEqual({ can_apply: true, reason: null, message: null });
  });
});
