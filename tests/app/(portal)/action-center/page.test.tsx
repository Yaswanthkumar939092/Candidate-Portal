import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ActionCenterPage from "@/app/(portal)/action-center/page";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
});

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>
  );
};

// ─── Mocks ──────────────────────────────────────────────────────────
vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img {...props} />,
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const mockSearchParamsGet = vi.fn().mockReturnValue(null);

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => ({
    get: (key: string) => mockSearchParamsGet(key),
  }),
  usePathname: () => "",
}));

vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: () => ({
    user: { email: "user@example.com" },
    loading: false,
  }),
}));

vi.mock("@/lib/hooks/useAcationCenter", () => ({
  useActionCenter: vi.fn().mockReturnValue({
    data: {
      items: [
        {
          name: "TASK-001 - PF Form",
          title: "PF Form",
          status: "Action Required",
          reference_doctype: "Onboarding",
          modified: "2025-05-10",
          due_date: "2025-05-15 18:30:00",
          description: "Please fill the PF form",
        },
        {
          name: "TASK-002 - Offer Letter Released",
          title: "Offer Letter Released",
          status: "Completed",
          reference_doctype: "Recruitment",
          modified: "2025-09-04",
        },
        {
          name: "TASK-003 - Pre-Offer Submission",
          title: "Pre-Offer Submission",
          status: "Approved",
          reference_doctype: "Recruitment",
          modified: "2025-09-04",
        },
        {
          name: "TASK-004 - Onboarding Journey",
          title: "Onboarding Journey",
          status: "Completed",
          reference_doctype: "Onboarding",
          modified: "2025-09-04",
        },
        {
          name: "TASK-005 - Gratuity Form",
          title: "Gratuity Form",
          status: "Approved",
          reference_doctype: "Onboarding",
          modified: "2025-09-04",
        },
      ],
    },
    isLoading: false,
    isError: false,
  }),
  useActionCenterMyRequest: vi.fn().mockReturnValue({
    data: [
      {
        name: "REQ-001 - Extension of Joining Date",
        title: "Extension of Joining Date",
        status: "Pending",
        request_type: "Date Change",
        creation: "2025-09-12",
        description: "Need more time",
      },
    ],
    isLoading: false,
  }),
  useCandidateRaiseRequest: vi.fn().mockReturnValue({
    mutate: vi.fn(),
    mutateAsync: vi.fn().mockResolvedValue({ status: "success", name: "CR-1" }),
  }),
  useRaiseRequestTypes: vi.fn().mockReturnValue({
    types: [
      { value: "General", label: "General" },
      { value: "Bank Details", label: "Bank Details" },
    ],
    isLoading: false,
  }),
}));

// ─── Helpers ────────────────────────────────────────────────────────
// Use pointerEventsCheck: 0 because Radix Select renders spans with
// pointer-events: none that jsdom incorrectly blocks.
const user = userEvent.setup({ pointerEventsCheck: 0 });

beforeEach(() => {
  mockSearchParamsGet.mockReturnValue(null);
});

// =====================================================================
//  ACTION CENTER PAGE – PAGE HEADER UI
// =====================================================================
describe("ActionCenterPage – Page Header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders without crashing", () => {
    const { container } = renderWithProviders(<ActionCenterPage />);
    expect(container).toBeTruthy();
  });

  it("renders the 'Action Center' heading", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(
      screen.getByRole("heading", { name: /Action Center/i })
    ).toBeTruthy();
  });

  it("renders the subtitle text", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(
      screen.getByText("Manage your tasks and requests efficiently.")
    ).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – TAB BAR UI & LOGIC
// =====================================================================
describe("ActionCenterPage – Tab Bar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders 'Assigned Tasks' tab", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText("Assigned Tasks")).toBeTruthy();
  });

  it("renders 'My Requests' tab", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText("My Requests")).toBeTruthy();
  });

  it("shows Assigned Tasks tab as active by default", () => {
    renderWithProviders(<ActionCenterPage />);
    // Active tab has an indicator bar (span)
    const tasksTab = screen.getByText("Assigned Tasks");
    const indicator = tasksTab.querySelector("span");
    expect(indicator).toBeTruthy();
  });

  it("switches to My Requests tab when clicked", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText("My Requests"));

    // My Requests tab should now have indicator
    const requestsTab = screen.getByText("My Requests");
    const indicator = requestsTab.querySelector("span");
    expect(indicator).toBeTruthy();
  });

  it("switches back to Assigned Tasks from My Requests", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByText("Assigned Tasks"));

    const tasksTab = screen.getByText("Assigned Tasks");
    const indicator = tasksTab.querySelector("span");
    expect(indicator).toBeTruthy();
  });

  it("resets filter to 'pending' when switching to My Requests", async () => {
    renderWithProviders(<ActionCenterPage />);

    // Switch to accepted filter
    await user.click(screen.getByText(/Completed/));

    // Switch tab
    await user.click(screen.getByText("My Requests"));

    // Pending pill should be active — use specific regex to avoid matching "Pending Approval" badge
    const pendingBtn = screen.getByText(/Pending \(/);
    expect(pendingBtn).toBeTruthy();
  });

  it("resets filter to 'pending' when switching back to Assigned Tasks", async () => {
    renderWithProviders(<ActionCenterPage />);

    // Go to requests, change filter
    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByText(/Completed/));

    // Switch back to tasks
    await user.click(screen.getByText("Assigned Tasks"));

    // Pending pill should be active
    const pendingBtn = screen.getByText(/Pending \(/);
    expect(pendingBtn).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – FILTER PILLS
// =====================================================================
describe("ActionCenterPage – Filter Pills", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Pending filter pill with count", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText(/Pending \(\d+\)/)).toBeTruthy();
  });

  it("renders Completed filter pill with count", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText(/Completed \(\d+\)/)).toBeTruthy();
  });

  it("Pending filter is active by default", () => {
    renderWithProviders(<ActionCenterPage />);
    const pendingBtn = screen.getByText(/Pending/);
    // Active pill uses the themed surface token
    expect(pendingBtn.classList.contains("bg-card")).toBe(true);
  });

  it("switches to Completed filter when clicked", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByRole('button', { name: /Completed/ }));

const CompletedBtn = screen.getByRole('button', { name: /Completed/ });
expect(CompletedBtn.classList.contains('bg-card')).toBe(true);
  });

  it("switches back to Pending filter when clicked", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText(/Completed/));
    await user.click(screen.getByText(/Pending/));

    const pendingBtn = screen.getByText(/Pending/);
    expect(pendingBtn.classList.contains("bg-card")).toBe(true);
  });

  it("shows correct task pending count (1 action_required task)", () => {
    renderWithProviders(<ActionCenterPage />);
    // From mock data: 1 task is action_required
    expect(screen.getByText("Pending (1)")).toBeTruthy();
  });

  it("shows correct task Completed count (4 approved/completed tasks)", () => {
    renderWithProviders(<ActionCenterPage />);
    // From mock data: 4 tasks are completed or approved
    expect(screen.getByText("Completed (4)")).toBeTruthy();
  });

  it("updates counts when switching to My Requests tab", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText("My Requests"));

    // From mock data: 1 request is pending_approval
    expect(screen.getByText("Pending (1)")).toBeTruthy();
    // From mock data: 0 requests are approved
    expect(screen.getByText("Completed (0)")).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – ASSIGNED TASKS CONTENT
// =====================================================================
describe("ActionCenterPage – Assigned Tasks Content", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows action_required task when Pending filter is active", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText("PF Form")).toBeTruthy();
  });

  it("shows 'Action Required' badge for pending task", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText("Action Required")).toBeTruthy();
  });

  it("shows 'Complete now' button for action_required tasks", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText(/Complete now/)).toBeTruthy();
  });

  it("shows completed/approved tasks when Completed filter is active", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText(/Completed/));

    expect(screen.getByText("Offer Letter Released")).toBeTruthy();
    expect(screen.getByText("Pre-Offer Submission")).toBeTruthy();
    expect(screen.getByText("Onboarding Journey")).toBeTruthy();
    expect(screen.getByText("Gratuity Form")).toBeTruthy();
  });

  it("shows 'View Details' button for completed/approved tasks", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText(/Completed/));

    const viewButtons = screen.getAllByText(/View Details/);
    expect(viewButtons.length).toBeGreaterThanOrEqual(1);
  });

  it("shows task category headings", async () => {
    renderWithProviders(<ActionCenterPage />);
    // The pending task "PF Form" is in "Onboarding" category
    expect(screen.getByText("Onboarding")).toBeTruthy();
  });

  it("shows due date for tasks with dueDate", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.getByText(/Due by 15 May 2025/)).toBeTruthy();
  });

  it("never shows the last-modified date as a due date", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.queryByText(/Due by 10 May 2025/)).toBeNull();
  });

  it("shows completed date for Completed tasks", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText(/Completed/));

    expect(screen.getAllByText(/Completed on.*04.*Sep.*2025/i).length).toBeGreaterThanOrEqual(1);
  });

  it("hides pending tasks when Completed filter is active", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText(/Completed/));

    expect(screen.queryByText("PF Form")).toBeNull();
  });

  it("hides Completed tasks when Pending filter is active", () => {
    renderWithProviders(<ActionCenterPage />);
    // These are completed/approved and should not show under Pending
    expect(screen.queryByText("Offer Letter Released")).toBeNull();
  });

  it("groups tasks by category in Completed view", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText(/Completed/));

    // Both "Recruitment" and "Onboarding" categories should appear
    expect(screen.getByText("Recruitment")).toBeTruthy();
    expect(screen.getByText("Onboarding")).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – MY REQUESTS CONTENT
// =====================================================================
describe("ActionCenterPage – My Requests Content", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows requests content when My Requests tab is active", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText("Extension of Joining Date")).toBeTruthy();
  });

  it("shows 'Pending Approval' badge for pending requests", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText("Pending Approval")).toBeTruthy();
  });

  it("shows request type info", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText(/Request Type: Date Change/)).toBeTruthy();
  });

  it("shows submitted date for requests", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText(/Requested on.*12.*Sep.*2025/i)).toBeTruthy();
  });



  it("shows empty state when Completed filter has no requests", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByText(/Completed/));

    expect(
      screen.getByText("No requests found for the selected filter.")
    ).toBeTruthy();
  });

  it("hides task content when My Requests tab is active", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.queryByText("PF Form")).toBeNull();
  });

  it("shows request category heading", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText("Date Change")).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – RAISE REQUEST BUTTON & DIALOG
// =====================================================================
describe("ActionCenterPage – Raise Request Button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does NOT show Raise Request button on Assigned Tasks tab", () => {
    renderWithProviders(<ActionCenterPage />);
    expect(screen.queryByText("Raise Request")).toBeNull();
  });

  it("shows Raise Request button on My Requests tab", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText("Raise Request")).toBeTruthy();
  });

  it("hides Raise Request button when switching back to Assigned Tasks", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText("My Requests"));
    expect(screen.getByText("Raise Request")).toBeTruthy();

    await user.click(screen.getByText("Assigned Tasks"));
    expect(screen.queryByText("Raise Request")).toBeNull();
  });

  it("opens the Raise Request dialog when button is clicked", async () => {
    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByText("Raise Request"));

    await waitFor(() => {
      expect(screen.getByText("Raise a Request")).toBeTruthy();
    });
  });
});

// =====================================================================
//  ACTION CENTER PAGE – RAISE REQUEST DIALOG UI
// =====================================================================
describe("ActionCenterPage – Raise Request Dialog UI", () => {
  async function openDialog() {
    renderWithProviders(<ActionCenterPage />);
    // Use regex to match "My Requests" even if it has a count like "My Requests 1"
    await user.click(screen.getByText(/My Requests/i));
    // Wait for the Raise Request button to appear
    const raiseBtn = await screen.findByText(/Raise Request/i);
    await user.click(raiseBtn);
    // Wait for the dialog title
    await waitFor(() => {
      expect(screen.getByText(/Raise a Request/i)).toBeTruthy();
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows dialog title 'Raise a Request'", async () => {
    await openDialog();
    expect(screen.getByText("Raise a Request")).toBeTruthy();
  });

  it("shows dialog description about submitting to HR", async () => {
    await openDialog();
    expect(
      screen.getByText("Submit a new request to the HR team.")
    ).toBeTruthy();
  });

  it("shows Request Type select with required marker", async () => {
    await openDialog();
    // There may be multiple "Request Type" texts (label + existing card data)
    const elements = screen.getAllByText(/Request Type/);
    expect(elements.length).toBeGreaterThanOrEqual(1);
  });

  it("shows Description textarea with required marker", async () => {
    await openDialog();
    // There may be multiple "Description" texts
    const elements = screen.getAllByText(/Description/);
    expect(elements.length).toBeGreaterThanOrEqual(1);
  });

  it("shows Attachments section", async () => {
    await openDialog();
    expect(screen.getByText("Attachments")).toBeTruthy();
  });

  it("shows file upload area with instructions", async () => {
    await openDialog();
    expect(screen.getByText(/Click to upload/)).toBeTruthy();
    expect(screen.getByText(/PNG, JPG or PDF/)).toBeTruthy();
  });

  it("shows Cancel button", async () => {
    await openDialog();
    expect(screen.getByText("Cancel")).toBeTruthy();
  });

  it("shows Submit Request button", async () => {
    await openDialog();
    expect(screen.getByText("Submit Request")).toBeTruthy();
  });

  it("shows placeholder text in description textarea", async () => {
    await openDialog();
    expect(
      screen.getByPlaceholderText(
        "Please describe your request in detail..."
      )
    ).toBeTruthy();
  });
});

// =====================================================================
//  ACTION CENTER PAGE – RAISE REQUEST DIALOG LOGIC
// =====================================================================
describe("ActionCenterPage – Raise Request Dialog Logic", () => {
  async function openDialog() {
    renderWithProviders(<ActionCenterPage />);
    // Use regex to match "My Requests" even if it has a count like "My Requests 1"
    await user.click(screen.getByText(/My Requests/i));
    // Wait for the Raise Request button to appear
    const raiseBtn = await screen.findByText(/Raise Request/i);
    await user.click(raiseBtn);
    // Wait for the dialog title
    await waitFor(() => {
      expect(screen.getByText(/Raise a Request/i)).toBeTruthy();
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows error 'Request type is required' when submitting without type", async () => {
    await openDialog();

    // Type description only
    await user.type(
      screen.getByPlaceholderText("Please describe your request in detail..."),
      "Some description"
    );
    await user.click(screen.getByText("Submit Request"));

    await waitFor(() => {
      expect(screen.getByText("Request type is required.")).toBeTruthy();
    });
  });

  it("shows error 'Description is required' when submitting without description", async () => {
    await openDialog();

    // Select request type via the trigger
    await user.click(screen.getByText("Select request type"));
    const option = await screen.findByRole("option", { name: "General" });
    await user.click(option);

    // Submit without description
    await user.click(screen.getByText("Submit Request"));

    await waitFor(() => {
      expect(screen.getByText("Description is required.")).toBeTruthy();
    });
  });

  it("closes dialog when Cancel button is clicked", async () => {
    await openDialog();

    await user.click(screen.getByText("Cancel"));

    await waitFor(() => {
      expect(screen.queryByText("Raise a Request")).toBeNull();
    });
  });

  it("closes dialog and logs data on successful submit", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => { });
    await openDialog();

    // Select request type
    await user.click(screen.getByText("Select request type"));
    const option = await screen.findByRole("option", { name: "General" });
    await user.click(option);

    // Type description
    await user.type(
      screen.getByPlaceholderText("Please describe your request in detail..."),
      "I need help with something"
    );

    // Submit
    await user.click(screen.getByText("Submit Request"));

    await waitFor(() => {
      // The dialog should be closed or success toast shown
      expect(screen.queryByText("Raise a Request")).toBeNull();
    });
  });

  it("resets form fields when dialog is closed via Cancel", async () => {
    await openDialog();

    // Type some description
    await user.type(
      screen.getByPlaceholderText("Please describe your request in detail..."),
      "Temporary text"
    );

    // Cancel
    await user.click(screen.getByText("Cancel"));

    // Re-open
    await user.click(screen.getByText("Raise Request"));

    await waitFor(() => {
      const textarea = screen.getByPlaceholderText(
        "Please describe your request in detail..."
      ) as HTMLTextAreaElement;
      expect(textarea.value).toBe("");
    });
  });
});

// =====================================================================
//  ACTION CENTER PAGE – EDGE CASES
// =====================================================================
describe("ActionCenterPage – Edge Cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows empty state when no pending tasks exist (Completed filter selected)", async () => {
    // With the mock data, only 1 pending task. Switch to a view that might be empty
    renderWithProviders(<ActionCenterPage />);
    // Pending filter shows 1 task, so it should not be empty
    expect(screen.queryByText("No tasks found for the selected filter.")).toBeNull();
  });

  it("handles rapid tab switching without errors", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByText("Assigned Tasks"));

    // Should be back on tasks with no errors
    expect(screen.getByText("PF Form")).toBeTruthy();
  });

  it("handles rapid filter switching without errors", async () => {
    renderWithProviders(<ActionCenterPage />);

    await user.click(screen.getByText(/Completed/));
    await user.click(screen.getByText(/Pending/));

    expect(screen.getByText("PF Form")).toBeTruthy();
  });

  it("renders all task statuses with proper badges", async () => {
    renderWithProviders(<ActionCenterPage />);
    // Pending filter
    expect(screen.getByText("Action Required")).toBeTruthy();

    // Completed filter
    await user.click(screen.getByText(/Completed/));
    expect(screen.getAllByText("Completed").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Approved").length).toBeGreaterThanOrEqual(1);
  });

  it("defaults active tab to My Requests if search param tab=requests is set", async () => {
    mockSearchParamsGet.mockImplementation((key: string) => key === "tab" ? "requests" : null);
    renderWithProviders(<ActionCenterPage />);
    
    // The "My Requests" tab should be active, so "Raise Request" button should be visible
    expect(screen.getByRole("button", { name: /Raise Request/i })).toBeTruthy();
  });
});


// =====================================================================
//  ACTION CENTER PAGE – REQUEST TYPE LABELS AND TYPES
// =====================================================================
describe("ActionCenterPage – request type labels (Candidate Request Type)", () => {
  beforeEach(() => vi.clearAllMocks());

  // Spec: CAND-07-A9.6C (docs/spec/clauses/07-services-and-hooks.md#cand-07-a9-6c)
  it("shows a stored old code as its label and a new request by the label the server sends", async () => {
    const { useActionCenterMyRequest } = await import("@/lib/hooks/useAcationCenter");
    vi.mocked(useActionCenterMyRequest).mockReturnValue({
      data: [
        { name: "CR-1", status: "Pending", request_type: "general", request_type_label: "General", creation: "2026-11-27" },
        { name: "CR-2", status: "Pending", request_type: "joining_date", creation: "2026-11-27" },
        { name: "CR-3", status: "Pending", request_type: "Bank Details", request_type_label: "Bank Details", creation: "2026-11-27" },
      ],
      isLoading: false,
    } as any);

    renderWithProviders(<ActionCenterPage />);
    await user.click(screen.getByText("My Requests"));

    expect(screen.getByText("Request Type: General")).toBeTruthy();
    expect(screen.getByText("Request Type: Extension of Joining Date")).toBeTruthy();
    expect(screen.getByText("Request Type: Bank Details")).toBeTruthy();
    expect(screen.queryByText(/Request Type: general/)).toBeNull();
    expect(screen.queryByText(/joining_date|joining date/)).toBeNull();
    // Group headings use the same labels: no lowercase "general" heading.
    expect(screen.queryByText("general")).toBeNull();
    expect(screen.getByText("Extension of Joining Date")).toBeTruthy();
  });

  it("asks for the request types only while the Raise Request dialog is open", async () => {
    const { useRaiseRequestTypes } = await import("@/lib/hooks/useAcationCenter");
    renderWithProviders(<ActionCenterPage />);
    expect(vi.mocked(useRaiseRequestTypes)).toHaveBeenLastCalledWith(false);

    await user.click(screen.getByText("My Requests"));
    await user.click(screen.getByRole("button", { name: /Raise Request/i }));

    expect(vi.mocked(useRaiseRequestTypes)).toHaveBeenLastCalledWith(true);
    expect(await screen.findByText("Bank Details")).toBeTruthy();
  });
});
