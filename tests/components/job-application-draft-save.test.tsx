import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";

// As the candidate fills the careers form, what they entered is kept as a Draft Job Applicant in Operate
// (OPS-1098): on Next Step and on Save draft. A failed save never blocks the form.

vi.mock("react-hook-form", async () => {
  const actual = await vi.importActual("react-hook-form");
  return { ...actual, useWatch: vi.fn(() => "") };
});
vi.mock("@/lib/contexts/job-application-context");
vi.mock("@/lib/hooks/useJobOpening");
vi.mock("@/lib/services/jobOpeningService", () => ({
  jobApplicationService: { saveDraft: vi.fn() },
}));
let searchParam: string | null = null;
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => ({ get: () => searchParam }),
}));
vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: () => ({ user: { email: "candidate@test.com" } }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/components/ui/field-renderer", () => ({
  DynamicFieldRenderer: () => <div />,
}));
vi.mock("@/components/onboarding/section-card", () => ({
  SectionCard: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { JobApplicationStep } from "@/components/jobs/job-applicant/DynamicField";
import * as jobAppContext from "@/lib/contexts/job-application-context";
import * as jobOpeningHooks from "@/lib/hooks/useJobOpening";
import { jobApplicationService } from "@/lib/services/jobOpeningService";

const refreshDrafts = vi.fn();

const tab = {
  tab: "Basic Information",
  sections: [
    { section: "Basic Information", fields: [{ fieldname: "applicant_name", label: "Name", fieldtype: "Data" }] },
  ],
};

const values = { applicant_name: "Laxman", custom_current_ctc: "12,00,000", phone_number: "", custom_other: undefined };
const methods: any = {
  handleSubmit: (fn: any) => (e: any) => {
    e?.preventDefault();
    return fn({ applicant_name: "Laxman" });
  },
  watch: vi.fn(() => ({ applicant_name: "Laxman" })),
  getValues: vi.fn(() => values),
  setValue: vi.fn(),
  reset: vi.fn(),
  control: {},
  formState: { errors: {} },
};

const renderStep = (props: Record<string, unknown> = {}) => {
  const onNext = vi.fn();
  render(
    <JobApplicationStep
      tab={tab as any}
      stepKey="basic_information"
      currentStep={0}
      totalSteps={3}
      jobID="ERPNext Consultant Pune"
      onNext={onNext}
      onPrev={vi.fn()}
      methods={methods}
      {...(props as any)}
    />,
  );
  return onNext;
};

describe("Careers application form keeps a draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchParam = null;
    vi.mocked(jobApplicationService.saveDraft).mockResolvedValue({ status: "saved" });
    (jobAppContext.useJobApp as any).mockReturnValue({ stepData: {}, setStepData: vi.fn() });
    (jobOpeningHooks.useCreateJobApplicant as any).mockReturnValue({ mutate: vi.fn(), isPending: false });
    (jobOpeningHooks.useRefreshDrafts as any).mockReturnValue(refreshDrafts);
  });

  it("saves the entered values as a draft for the opening when the candidate goes to the next step", async () => {
    const onNext = renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Next Step/ }));
    await waitFor(() => expect(jobApplicationService.saveDraft).toHaveBeenCalledTimes(1));
    expect(vi.mocked(jobApplicationService.saveDraft).mock.calls[0][0]).toEqual({
      job_opening: "ERPNext Consultant Pune",
      form_data: {
        applicant_name: "Laxman",
        custom_current_ctc: 1200000,
        phone_number: null,
        custom_other: null,
      },
    });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("saves on the Save draft button and says so", async () => {
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Draft saved."));
    expect(jobApplicationService.saveDraft).toHaveBeenCalledTimes(1);
  });

  // OPS-1112: Home and My Jobs read the drafts list; a saved draft makes them ask again.
  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.8C (docs/spec/clauses/04-dashboard.md#cand-04-a9-8c)
  it("makes the drafts lists ask again after a draft is saved, and not when the save fails", async () => {
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() => expect(refreshDrafts).toHaveBeenCalledTimes(1));

    vi.mocked(jobApplicationService.saveDraft).mockRejectedValue(new Error("boom"));
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(refreshDrafts).toHaveBeenCalledTimes(1);
  });

  it("does not stop the candidate when the draft cannot be saved", async () => {
    vi.mocked(jobApplicationService.saveDraft).mockRejectedValue(new Error("boom"));
    const onNext = renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Next Step/ }));
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("tells a candidate who has already applied, instead of saving a draft", async () => {
    vi.mocked(jobApplicationService.saveDraft).mockResolvedValue({ status: "submitted" });
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("You have already applied for this job."),
    );
  });

  it("runs saves one at a time, so two quick saves cannot make two drafts", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const order: string[] = [];
    vi.mocked(jobApplicationService.saveDraft)
      .mockImplementationOnce(async () => {
        order.push("first-start");
        await gate;
        order.push("first-end");
        return { status: "saved" };
      })
      .mockImplementationOnce(async () => {
        order.push("second-start");
        return { status: "saved" };
      });
    renderStep();
    fireEvent.click(screen.getByRole("button", { name: /Next Step/ }));
    await waitFor(() => expect(order).toEqual(["first-start"]));
    fireEvent.click(screen.getByRole("button", { name: /Next Step/ }));
    await new Promise((r) => setTimeout(r, 20));
    expect(order).toEqual(["first-start"]);
    release();
    await waitFor(() => expect(order).toEqual(["first-start", "first-end", "second-start"]));
  });

  it("does nothing for a campus invite", () => {
    searchParam = "invite-1";
    renderStep();
    expect(screen.queryByRole("button", { name: /Save draft/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Next Step/ }));
    expect(jobApplicationService.saveDraft).not.toHaveBeenCalled();
  });
});
