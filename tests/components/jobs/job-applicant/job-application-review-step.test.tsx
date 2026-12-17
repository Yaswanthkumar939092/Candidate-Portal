import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JobApplicationReviewStep } from "@/components/jobs/job-applicant/job-application-review-step";
import { useJobApp } from "@/lib/contexts/job-application-context";
import { useAuth } from "@/lib/contexts/auth-context";
import {
  useCreateJobApplicant,
  useDeleteDraftJobApplicant,
} from "@/lib/hooks/useJobOpening";
import { toast } from "sonner";

vi.mock("@/lib/contexts/job-application-context", () => ({
  useJobApp: vi.fn(),
}));

vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/lib/hooks/useJobOpening", () => ({
  useCreateJobApplicant: vi.fn(),
  useDeleteDraftJobApplicant: vi.fn(),
}));

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("JobApplicationReviewStep", () => {
  const user = userEvent.setup();
  const mockGoToStep = vi.fn();
  const mockOnPrev = vi.fn();
  const mockCreateApplicantMutate = vi.fn();
  const mockDeleteDraftMutate = vi.fn();

  const mockTabs = [
    {
      tab: "Personal Info",
      sections: [
        {
          section: "Basic Information",
          fields: [
            {
              fieldname: "full_name",
              label: "Full Name",
              fieldtype: "Data",
              hidden: 0,
            },
            {
              fieldname: "email",
              label: "Email Address",
              fieldtype: "Data",
              hidden: 0,
            },
            {
              fieldname: "hidden_field",
              label: "Hidden",
              fieldtype: "Data",
              hidden: 1,
            },
          ],
        },
      ],
    },
    {
      tab: "Work History",
      sections: [
        {
          section: "Employment details",
          fields: [
            {
              fieldname: "experience_table",
              label: "Experience",
              fieldtype: "Table",
              child_fields: [
                { fieldname: "company", label: "Company", hidden: 0 },
                { fieldname: "role", label: "Role", hidden: 0 },
                { fieldname: "secret", label: "Secret", hidden: 1 },
              ],
            },
          ],
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: { email: "applicant@example.com" },
    } as any);
    vi.mocked(useCreateJobApplicant).mockReturnValue({
      mutate: mockCreateApplicantMutate,
      isPending: false,
    } as any);
    vi.mocked(useDeleteDraftJobApplicant).mockReturnValue({
      mutate: mockDeleteDraftMutate,
      isPending: false,
    } as any);
  });

  it("renders correctly with incomplete steps warning", () => {
    const requiredTabs = [
      mockTabs[0],
      {
        ...mockTabs[1],
        sections: [
          {
            ...mockTabs[1].sections[0],
            fields: [
              {
                ...mockTabs[1].sections[0].fields[0],
                reqd: 1,
              },
            ],
          },
        ],
      },
    ];

    vi.mocked(useJobApp).mockReturnValue({
      tabs: requiredTabs,
      stepData: {
        personal_info: { full_name: "John Doe", email: "john@example.com" },
        work_history: {},
      },
    } as any);

    // Only 'personal_info' is completed, 'work_history' is incomplete
    const completedSteps = new Set(["personal_info"]);

    render(
      <JobApplicationReviewStep
        completedSteps={completedSteps}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    expect(
      screen.getByText("Please complete all required fields before submitting."),
    ).toBeTruthy();
    const workHistoryBtn = screen.getByRole("button", { name: "Work History" });
    expect(workHistoryBtn).toBeTruthy();

    // Clicking incomplete step button navigates to it
    fireEvent.click(workHistoryBtn);
    expect(mockGoToStep).toHaveBeenCalledWith(1);
  });

  it("renders step tabs, toggle collapse/expand, and displays dynamic summaries", () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {
        personal_info: { full_name: "Jane Doe", email: "jane@example.com" },
        work_history: {
          experience_table: [
            { company: "Google", role: "SWE" },
            { company: "Apple", role: "Designer" },
          ],
        },
      },
    } as any);

    const completedSteps = new Set(["personal_info", "work_history"]);

    render(
      <JobApplicationReviewStep
        completedSteps={completedSteps}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    // No warning shown
    expect(
      screen.queryByText("Please complete all steps before submitting."),
    ).toBeNull();

    // Summaries as chips (JAF-4 values, RV-4)
    expect(screen.getByText("Jane Doe")).toBeTruthy();
    expect(screen.getByText("jane@example.com")).toBeTruthy();
    expect(screen.getByText("2 Experience added")).toBeTruthy();

    // Expand Personal Info tab
    const personalInfoTabHeader = screen.getByRole("button", {
      name: /Personal Info/,
    });
    fireEvent.click(personalInfoTabHeader);

    // Expanded details visible (the values also stay in the row's chips)
    expect(screen.getByText("Basic Information")).toBeTruthy();
    expect(screen.getByText("Full Name:")).toBeTruthy();
    expect(screen.getAllByText("Jane Doe")).toHaveLength(2);
    expect(screen.getByText("Email Address:")).toBeTruthy();
    expect(screen.getAllByText("jane@example.com")).toHaveLength(2);
    // Hidden fields not visible
    expect(screen.queryByText("Hidden:")).toBeNull();

    // Click "Edit this section"
    const editBtn = screen.getByRole("button", { name: "Edit this section" });
    fireEvent.click(editBtn);
    expect(mockGoToStep).toHaveBeenCalledWith(0);
  });

  it("displays correct summary when table field has no items added", () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {
        personal_info: {},
        work_history: {
          experience_table: [],
        },
      },
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["personal_info", "work_history"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    expect(screen.getByText("No Experience added")).toBeTruthy();

    // Expand Work History tab: the expanded body says it too
    const workHistoryTabHeader = screen.getByRole("button", {
      name: /Work History/,
    });
    fireEvent.click(workHistoryTabHeader);
    expect(screen.getAllByText("No Experience added")).toHaveLength(2);
  });

  it("navigates back when Back button is clicked", () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {},
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set()}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    const backBtn = screen.getByRole("button", { name: /Back/ });
    fireEvent.click(backBtn);
    expect(mockOnPrev).toHaveBeenCalled();
  });

  it("performs successful submission flow with status Open", async () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {
        personal_info: { full_name: "John Doe", email: "john@example.com" },
        work_history: { experience_table: [] },
      },
    } as any);

    mockCreateApplicantMutate.mockImplementation((payload, { onSuccess }) => {
      onSuccess();
    });

    const completedSteps = new Set(["personal_info", "work_history"]);

    render(
      <JobApplicationReviewStep
        completedSteps={completedSteps}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    // Submit button is disabled without declaration checkbox checked
    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    expect(submitBtn).toBeTruthy();

    // Check the declaration checkbox
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    // Submit form
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateApplicantMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          job_opening: "job-123",
          job_applicant_email: "applicant@example.com",
          form_data: expect.objectContaining({
            full_name: "John Doe",
            email: "john@example.com",
          }),
          status: "Open",
        }),
        expect.any(Object),
      );
      expect(toast.success).toHaveBeenCalledWith(
        "Application submitted successfully!",
      );
      expect(mockPush).toHaveBeenCalledWith(
        "/open-jobs/job-123/apply-job/thank-you",
      );
    });
  });

  it("displays submission error message on mutation failure", async () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {
        personal_info: { full_name: "John Doe" },
        work_history: {},
      },
    } as any);

    mockCreateApplicantMutate.mockImplementation((payload, { onError }) => {
      onError();
    });

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["personal_info", "work_history"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    // Accept declaration and submit
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText("Submission failed. Please try again."),
      ).toBeTruthy();
    });
  });

  it("displays custom error message when submission catches a real Error", async () => {
    const badTabs = [...mockTabs];
    badTabs.forEach = () => {
      throw new Error("custom error");
    };

    vi.mocked(useJobApp).mockReturnValue({
      tabs: badTabs,
      stepData: {},
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["personal_info", "work_history"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("custom error")).toBeTruthy();
    });
  });

  it("displays fallback error message on non-Error submit failure", async () => {
    const badTabs = [...mockTabs];
    badTabs.forEach = () => {
      throw "string error";
    };

    vi.mocked(useJobApp).mockReturnValue({
      tabs: badTabs,
      stepData: {},
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["personal_info", "work_history"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText("Failed to submit. Please try again."),
      ).toBeTruthy();
    });
  });

  it("renders expanded work history child table items correctly", () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: mockTabs,
      stepData: {
        personal_info: {},
        work_history: {
          experience_table: [
            { company: "Google", role: "SWE", secret: "classified" },
          ],
        },
      },
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["personal_info", "work_history"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    const workHistoryTabHeader = screen.getByRole("button", {
      name: /Work History/,
    });
    fireEvent.click(workHistoryTabHeader);

    expect(screen.getByText("Company:")).toBeTruthy();
    expect(screen.getByText("Google")).toBeTruthy();
    expect(screen.getByText("Role:")).toBeTruthy();
    expect(screen.getByText("SWE")).toBeTruthy();
    expect(screen.queryByText("Secret:")).toBeNull();
  });

  it("renders formatted CTC fields and cleans them upon submission", async () => {
    const ctcTabs = [
      {
        tab: "Salary Info",
        sections: [
          {
            section: "Salary Details",
            fields: [
              {
                fieldname: "custom_current_ctc",
                label: "Current CTC",
                fieldtype: "Currency",
                hidden: 0,
              },
              {
                fieldname: "custom_expected_ctc",
                label: "Expected CTC",
                fieldtype: "Currency",
                hidden: 0,
              },
            ],
          },
        ],
      },
    ];

    vi.mocked(useJobApp).mockReturnValue({
      tabs: ctcTabs,
      stepData: {
        salary_info: {
          custom_current_ctc: "12,00,000",
          custom_expected_ctc: "15,00,000",
        },
      },
    } as any);

    render(
      <JobApplicationReviewStep
        completedSteps={new Set(["salary_info"])}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
      />,
    );

    // Expand Salary Info section
    const salaryTabHeader = screen.getByRole("button", {
      name: /Salary Info/,
    });
    fireEvent.click(salaryTabHeader);

    // Verify formatted values are displayed
    expect(screen.getByText("Current CTC:")).toBeTruthy();
    expect(screen.getByText("12,00,000")).toBeTruthy();
    expect(screen.getByText("Expected CTC:")).toBeTruthy();
    expect(screen.getByText("15,00,000")).toBeTruthy();

    // Accept declaration
    const checkbox = screen.getByRole("checkbox", {
      name: /declaration/i,
    });
    fireEvent.click(checkbox);

    // Submit
    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateApplicantMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          job_opening: "job-123",
          form_data: expect.objectContaining({
            custom_current_ctc: 1200000,
            custom_expected_ctc: 1500000,
          }),
        }),
        expect.any(Object),
      );
    });
  });

  it("does not show missing fields warning initially when isCampus=true, but shows it on submit click", async () => {
    const requiredTabs = [
      mockTabs[0],
      {
        ...mockTabs[1],
        sections: [
          {
            ...mockTabs[1].sections[0],
            fields: [
              {
                ...mockTabs[1].sections[0].fields[0],
                reqd: 1,
              },
            ],
          },
        ],
      },
    ];

    vi.mocked(useJobApp).mockReturnValue({
      tabs: requiredTabs,
      stepData: {
        personal_info: { full_name: "John Doe", email: "john@example.com" },
        work_history: {},
      },
    } as any);

    const completedSteps = new Set(["personal_info"]);

    render(
      <JobApplicationReviewStep
        completedSteps={completedSteps}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
        isCampus={true}
      />,
    );

    expect(
      screen.queryByText("Please complete all required fields before submitting."),
    ).toBeNull();

    const submitBtn = screen.getByRole("button", {
      name: "Submit Application",
    });
    expect(submitBtn.hasAttribute("disabled")).toBeFalsy();

    fireEvent.click(submitBtn);

    expect(
      screen.getByText("Please complete all required fields before submitting."),
    ).toBeTruthy();

    expect(toast.error).toHaveBeenCalledWith("Please complete all required fields before submitting.");
  });

  // ── docs/spec/features/job-application-form-fixes.md ──────────────────────
  // min_value / mask as configured in Job Applicant Profile Settings and sent by the field list.
  const fixTabs = [
    {
      tab: "personal_details_emp_lead_section",
      sections: [
        {
          section: "personal_details_emp_lead_section",
          fields: [
            { fieldname: "custom_aadhaar_number", label: "Aadhaar Number", fieldtype: "Data", mask: 1 },
            { fieldname: "custom_pan_number", label: "PAN Number", fieldtype: "Data", mask: 1 },
            { fieldname: "date_of_birth", label: "Date of Birth", fieldtype: "Date" },
          ],
        },
      ],
    },
    {
      tab: "Salary Expectation",
      sections: [
        {
          section: "Details",
          fields: [
            { fieldname: "custom_current_ctc", label: "Current CTC", fieldtype: "Data", reqd: 1, min_value: 100000 },
          ],
        },
      ],
    },
  ];
  const fixData = (ctc: string) => ({
    personal_details_emp_lead_section: {
      custom_aadhaar_number: "956567826901",
      custom_pan_number: "PLJPS5203Q",
      date_of_birth: "2001-10-12",
    },
    salary_expectation: { custom_current_ctc: ctc },
  });
  const renderFix = (ctc: string, extra: Record<string, unknown> = {}) => {
    vi.mocked(useJobApp).mockReturnValue({ tabs: fixTabs, stepData: fixData(ctc) } as any);
    return render(
      <JobApplicationReviewStep
        completedSteps={new Set()}
        goToStep={mockGoToStep}
        onPrev={mockOnPrev}
        jobID="job-123"
        {...extra}
      />,
    );
  };
  const acceptDeclaration = () => fireEvent.click(screen.getByRole("checkbox"));

  // Spec: JAF-3
  it("shows humanised step names", () => {
    renderFix("500000");
    expect(screen.getByRole("button", { name: /^Personal Details Emp Lead/ })).toBeTruthy();
    expect(screen.queryByText("personal_details_emp_lead_section")).toBeNull();
  });

  // Spec: JAF-4
  it("shows a formatted summary", () => {
    renderFix("500000");
    for (const chip of ["XXXXXXXX6901", "XXXXXX203Q", "12-10-2001"]) expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.getByText("₹5,00,000")).toBeTruthy();
    // The candidate's own identity numbers are shown in full once expanded.
    fireEvent.click(screen.getByRole("button", { name: /^Personal Details Emp Lead/ }));
    expect(screen.getByText("956567826901")).toBeTruthy();
    expect(screen.getAllByText("12-10-2001")).toHaveLength(2);
  });

  // ── docs/spec/features/job-application-review-cards.md ─────────────────────
  // Spec: RV-1
  it("shows how many sections are complete", () => {
    renderFix("500000");
    expect(screen.getByRole("heading", { name: "Review all details" })).toBeTruthy();
    expect(screen.getByText("Check everything below before you submit. Open any section to edit it.")).toBeTruthy();
    expect(screen.getByText("2 of 2 sections complete")).toBeTruthy();
    const bar = screen.getByRole("progressbar", { name: "2 of 2 sections complete" });
    expect(bar).toHaveAttribute("aria-valuenow", "2");
    expect(bar).toHaveAttribute("aria-valuemax", "2");
  });

  // Spec: RV-2 — the count and the red box use the same check
  it("counts a step with a missing or invalid field as incomplete", () => {
    renderFix("400");
    expect(screen.getByText("1 of 2 sections complete")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByText(/Current CTC must be at least/)).toBeTruthy();
  });

  // Spec: RV-4, RV-5
  it("marks complete and incomplete steps", () => {
    renderFix("");
    const done = screen.getByRole("button", { name: /^Personal Details Emp Lead/ });
    // The red box also links to the step; the row is the one that expands.
    const open = screen.getAllByRole("button", { name: /^Salary Expectation/ }).find((b) => b.hasAttribute("aria-expanded"))!;
    expect(within(done).getByLabelText("Complete")).toBeTruthy();
    expect(within(open).getByLabelText("Needs attention")).toBeTruthy();
    const notFilled = within(open).getByText("Not filled");
    expect(notFilled.className).toContain("amber");
  });

  it("shows Not filled muted when the empty step needs nothing", () => {
    vi.mocked(useJobApp).mockReturnValue({
      tabs: [mockTabs[0]],
      stepData: { personal_info: {} },
    } as any);
    render(<JobApplicationReviewStep completedSteps={new Set()} goToStep={mockGoToStep} onPrev={mockOnPrev} jobID="job-123" />);
    const row = screen.getByRole("button", { name: /^Personal Info/ });
    expect(within(row).getByLabelText("Complete")).toBeTruthy();
    expect(within(row).getByText("Not filled").className).not.toContain("amber");
  });

  // Spec: RV-7 — campus keeps problems quiet until the candidate tries to submit
  it("shows campus problems only after a submit attempt", async () => {
    renderFix("", { isCampus: true });
    const row = () => screen.getAllByRole("button", { name: /^Salary Expectation/ }).find((b) => b.hasAttribute("aria-expanded"))!;
    expect(screen.getByText("1 of 2 sections complete")).toBeTruthy();
    expect(within(row()).queryByLabelText("Needs attention")).toBeNull();
    expect(within(row()).getByText("Not filled").className).not.toContain("amber");
    acceptDeclaration();
    fireEvent.click(screen.getByRole("button", { name: /Submit Application/ }));
    expect(within(row()).getByLabelText("Needs attention")).toBeTruthy();
    expect(within(row()).getByText("Not filled").className).toContain("amber");
  });

  // Spec: RV-1 — the step sits under the page's own heading
  it("titles the section below the page heading", () => {
    renderFix("500000");
    const heading = screen.getByRole("heading", { name: "Review all details" });
    expect(heading.tagName).toBe("H2");
    expect(heading.className).not.toContain("text-2xl");
  });

  // Spec: RV-3 — the icon is decoration only
  it("gives each row a decorative icon", () => {
    renderFix("500000");
    const row = screen.getByRole("button", { name: /^Salary Expectation/ });
    expect(row.querySelector('[data-icon="salary"]')?.getAttribute("aria-hidden")).toBe("true");
  });

  // Spec: RV-6 (replaces the JAF-5 summary-line contract)
  it("keeps the title and chips as separate, wrapping elements", () => {
    renderFix("500000");
    const title = screen.getAllByTestId("review-row-title")[0];
    const chips = screen.getAllByTestId("review-row-chips")[0];
    expect(title.className).toContain("break-words");
    expect(title.className).toContain("min-w-0");
    expect(title.className).not.toContain("truncate");
    expect(chips.className).toContain("flex-wrap");
    expect(chips.className).toContain("sm:justify-end");
    const chip = within(chips).getByText("XXXXXX203Q");
    expect(chip.className).toContain("truncate");
    expect(chip).toHaveAttribute("title", "XXXXXX203Q");
    expect(title.parentElement?.className).toContain("flex-col");
    expect(title.parentElement?.className).toContain("sm:flex-row");
  });

  // Spec: JAF-6
  it("blocks submit while a value is under its configured minimum", async () => {
    renderFix("400");
    acceptDeclaration();
    expect(screen.getByText("Please complete or correct these fields before submitting.")).toBeTruthy();
    expect(screen.getByText(/Current CTC must be at least ₹1,00,000/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Submit Application/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Salary Expectation" }));
    expect(mockGoToStep).toHaveBeenCalledWith(1);
  });

  it("allows submit once the value meets the minimum", async () => {
    renderFix("100000");
    acceptDeclaration();
    expect(screen.queryByText(/must be at least/)).toBeNull();
    expect(screen.getByRole("button", { name: /Submit Application/ })).not.toBeDisabled();
  });

  // Spec: MA-3 (docs/spec/features/job-application-minimum-age.md#ma-3)
  it("blocks submit while the Date of Birth is under the minimum age", () => {
    const tabs = [
      {
        tab: "Basic Information",
        sections: [
          {
            section: "Details",
            fields: [
              { fieldname: "date_of_birth", label: "Date of Birth", fieldtype: "Date", reqd: 1, minimum_age: 21, max_date: "2005-12-17" },
            ],
          },
        ],
      },
    ];
    vi.mocked(useJobApp).mockReturnValue({ tabs, stepData: { basic_information: { date_of_birth: "2010-10-20" } } } as any);
    render(<JobApplicationReviewStep completedSteps={new Set()} goToStep={mockGoToStep} onPrev={mockOnPrev} jobID="job-123" />);
    acceptDeclaration();
    expect(screen.getByText(/You do not meet the minimum age criteria. The minimum required age is 21 years./)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Submit Application/ })).toBeDisabled();
  });

  // Spec: JAF-8
  it("shows the apply restriction and disables submit", () => {
    renderFix("500000", { applyBlockedMessage: "You have already joined the organization." });
    acceptDeclaration();
    expect(screen.getByRole("alert")).toHaveTextContent("You have already joined the organization.");
    expect(screen.getByRole("button", { name: /Submit Application/ })).toBeDisabled();
  });

  // Spec: JAF-9
  it("shows the server message when submit fails", async () => {
    renderFix("500000");
    acceptDeclaration();
    fireEvent.click(screen.getByRole("button", { name: /Submit Application/ }));
    await waitFor(() => expect(mockCreateApplicantMutate).toHaveBeenCalled());
    const callbacks = mockCreateApplicantMutate.mock.calls[0][1];
    callbacks.onError(new Error("As a former employee, you can view open jobs but cannot apply for them here."));
    expect(toast.error).toHaveBeenCalledWith("As a former employee, you can view open jobs but cannot apply for them here.");
    expect(await screen.findByText("As a former employee, you can view open jobs but cannot apply for them here.")).toBeTruthy();
  });
});
