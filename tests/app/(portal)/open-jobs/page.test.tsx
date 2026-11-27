import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import OpenJobsPage from "@/app/(portal)/open-jobs/page";
import { useAuth } from "@/lib/contexts/auth-context";
import { useJobOpening } from "@/lib/hooks/useJobOpening";
import { useGetSavedJobs, useToggleSavedJob } from "@/lib/hooks/useSavedJobs";
import { toast } from "sonner";
import React from "react";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock auth context
vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: vi.fn(),
}));

// Mock hooks
vi.mock("@/lib/hooks/useJobOpening", () => ({
  useJobOpening: vi.fn(),
}));

vi.mock("@/lib/hooks/useSavedJobs", () => ({
  useGetSavedJobs: vi.fn(),
  useToggleSavedJob: vi.fn(),
}));

vi.mock("@/lib/careers/milestone", () => ({ SAVED_AND_DRAFTS_ENABLED: true }));

const mockTakePendingResume = vi.fn();
vi.mock("@/lib/careers/pending-resume", () => ({
  takePendingResume: (...args: unknown[]) => mockTakePendingResume(...args),
}));
vi.mock("@/components/jobs/smart-career-match", () => ({
  SmartCareerMatch: ({ initialFile }: { initialFile?: File | null }) => (
    <div data-testid="smart-career-match">{initialFile ? initialFile.name : "no file"}</div>
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("OpenJobsPage - Saved Jobs", () => {
  const mockMutate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(useAuth).mockReturnValue({
      user: { email: "candidate@test.com" },
    } as any);

    vi.mocked(useJobOpening).mockReturnValue({
      data: {
        columns: [
          { fieldname: "job_title", label: "Job Title", value_key: "job_title" },
          { fieldname: "company", label: "Company", value_key: "company" },
          { fieldname: "location", label: "Location", value_key: "location" },
          { fieldname: "status", label: "Status", value_key: "status" },
        ],
        openings: [
          {
            name: "HR-OPN-1",
            job_title: "Developer Job",
            company: "Test Corp",
            location: "Remote",
            employment_type: "Full-time",
            custom_work_experience: "3 years",
            lower_range: 10,
            upper_range: 15,
            description: "<p>Job Description HTML</p>",
            status: "Open",
            saved: true,
          },
        ],
      },
    } as any);

    vi.mocked(useGetSavedJobs).mockReturnValue({
      data: { saved_job_openings: ["HR-OPN-1"] },
      isLoading: false,
    } as any);

    vi.mocked(useToggleSavedJob).mockReturnValue({
      mutate: mockMutate,
    } as any);
  });

  it("renders open jobs list with correct bookmark status", async () => {
    render(<OpenJobsPage />);

    // Go to "View All" tab
    const viewAllTab = screen.getByRole("button", { name: "View All" });
    fireEvent.click(viewAllTab);

    expect(screen.getByText("Developer Job")).toBeInTheDocument();
    
    // Check if the bookmark button is rendered as "Remove bookmark" because HR-OPN-1 is bookmarked
    expect(screen.getByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
  });

  it("calls toggle mutation on bookmark button click", async () => {
    render(<OpenJobsPage />);

    // Go to "View All" tab
    const viewAllTab = screen.getByRole("button", { name: "View All" });
    fireEvent.click(viewAllTab);

    const bookmarkBtn = screen.getByRole("button", { name: "Remove bookmark" });
    fireEvent.click(bookmarkBtn);

    expect(mockMutate).toHaveBeenCalledWith(
      { email: "candidate@test.com", jobId: "HR-OPN-1" },
      expect.any(Object)
    );
  });
});

describe("OpenJobsPage - shared job link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useJobOpening).mockReturnValue({
      data: {
        columns: [],
        openings: [
          { name: "HR-OPN-7", job_title: "Shared Role", company: "Test Corp", location: "Pune", description: "<p>JD</p>", status: "Open" },
        ],
      },
    } as any);
  });

  afterEach(() => window.history.pushState({}, "", "/"));

  it("searches for the shared job and opens its details", async () => {
    window.history.pushState({}, "", "/open-jobs?job=HR-OPN-7");
    render(<OpenJobsPage />);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Shared Role")).toBeInTheDocument();
    expect(vi.mocked(useJobOpening)).toHaveBeenCalledWith(expect.objectContaining({ searchTerm: "HR-OPN-7" }));
  });

  it("opens no dialog and runs no search without ?job=", () => {
    window.history.pushState({}, "", "/open-jobs");
    render(<OpenJobsPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(vi.mocked(useJobOpening)).not.toHaveBeenCalledWith(expect.objectContaining({ searchTerm: "HR-OPN-7" }));
  });
});


describe("OpenJobsPage - smart-match flag and the parked resume (OPS-1018)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTakePendingResume.mockResolvedValue(new File(["cv"], "cv.pdf", { type: "application/pdf" }));
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: [] }, isLoading: false } as any);
    vi.mocked(useJobOpening).mockReturnValue({ data: { columns: [], openings: [] } } as any);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.pushState({}, "", "/");
  });

  // Spec: CAND-01-A1.5D (docs/spec/clauses/01-overview-routing-and-session.md#cand-01-a1-5d)
  it("drops a resume parked for ?tab=smart-match while the flag is off, and shows no Smart Career Match tab", async () => {
    window.history.pushState({}, "", "/open-jobs?tab=smart-match");
    render(<OpenJobsPage />);

    await waitFor(() => expect(mockTakePendingResume).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button", { name: "Smart Career Match" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("smart-career-match")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View All" })).toBeInTheDocument();
  });

  it("does not touch the parked resume on a plain visit while the flag is off", async () => {
    window.history.pushState({}, "", "/open-jobs");
    render(<OpenJobsPage />);

    expect(await screen.findByRole("button", { name: "View All" })).toBeInTheDocument();
    expect(mockTakePendingResume).not.toHaveBeenCalled();
  });

  it("opens Smart Career Match with the parked resume when the flag is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SMART_MATCH", "true");
    window.history.pushState({}, "", "/open-jobs?tab=smart-match");
    render(<OpenJobsPage />);

    expect(await screen.findByText("cv.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Smart Career Match" })).toBeInTheDocument();
    expect(mockTakePendingResume).toHaveBeenCalledTimes(1);
  });
});
