import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { JobDetailDialog } from "@/components/jobs/job-detail-dialog"
import { JobOpeningService } from "@/lib/services/jobOpeningService"
import { useRouter } from "next/navigation"
import React from "react"

// ─── Mocks ──────────────────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
}))

// Mock lucide-react icons
vi.mock("lucide-react", async () => {
  const actual = await vi.importActual("lucide-react")
  return {
    ...actual,
    MapPin: () => <div data-testid="icon-location" />,
    Building2: () => <div data-testid="icon-building" />,
    Clock: () => <div data-testid="icon-clock" />,
    IndianRupee: () => <div data-testid="icon-rupee" />,
  }
})

describe("JobDetailDialog", () => {
  const user = userEvent.setup()
  const mockPush = vi.fn()
  const mockOnOpenChange = vi.fn()

  const mockJob = {
    id: "job-1",
    title: "Senior React Developer",
    company: "Tech Corp",
    location: "New York, NY",
    experience: "3-5 years",
    salary: "10-15 LPA",
    lower_range: "10",
    upper_range: "15",
    type: "Full-time",
    skills: ["react", "typescript", "node.js"],
    matchPercentage: 85,
    description: "<p>Build amazing React applications</p>",
    custom_qualifications: ["BS in Computer Science", "5+ years experience"],
  }

  beforeEach(() => {
    vi.clearAllMocks()
    ;(useRouter as any).mockReturnValue({
      push: mockPush,
    })
  })

  it("returns null when job is null", () => {
    const { container } = render(
      <JobDetailDialog
        job={null}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    expect(container.firstChild).toBeNull()
  })

  it("renders dialog when open is true", () => {
    render(
      <JobDetailDialog
        job={mockJob}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    expect(screen.getByText("Senior React Developer")).toBeTruthy()
  })

  it("renders job details (company, location, type, salary)", () => {
    render(
      <JobDetailDialog
        job={mockJob}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    expect(screen.getByText("Tech Corp")).toBeTruthy()
    expect(screen.getByText("New York, NY")).toBeTruthy()
    expect(screen.getByText("Full-time")).toBeTruthy()
    expect(screen.getByText(/10 - 15 LPA/)).toBeTruthy()
  })

  it("renders job description section", () => {
    render(
      <JobDetailDialog
        job={mockJob}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    expect(screen.getByText("Job Description")).toBeTruthy()
    expect(screen.getByText("Build amazing React applications")).toBeTruthy()
  })

  describe("description missing from the list row (OPS-1100)", () => {
    const listRow = { ...mockJob, description: "" }

    it("reads the description from the opening and shows it", async () => {
      const spy = vi
        .spyOn(JobOpeningService, "getOpeningDescription")
        .mockResolvedValue("<p>Fetched description body</p>")
      render(<JobDetailDialog job={listRow} open={true} onOpenChange={mockOnOpenChange} />)
      expect(await screen.findByText("Fetched description body")).toBeTruthy()
      expect(spy).toHaveBeenCalledWith("job-1")
    })

    it("does not fetch when the row already has a description", () => {
      const spy = vi.spyOn(JobOpeningService, "getOpeningDescription")
      render(<JobDetailDialog job={mockJob} open={true} onOpenChange={mockOnOpenChange} />)
      expect(spy).not.toHaveBeenCalled()
    })

    it("says so when the opening has no description", async () => {
      vi.spyOn(JobOpeningService, "getOpeningDescription").mockResolvedValue("")
      render(<JobDetailDialog job={listRow} open={true} onOpenChange={mockOnOpenChange} />)
      expect(await screen.findByText(/not available yet/i)).toBeTruthy()
    })

    it("says so when the request fails", async () => {
      vi.spyOn(JobOpeningService, "getOpeningDescription").mockRejectedValue(new Error("boom"))
      render(<JobDetailDialog job={listRow} open={true} onOpenChange={mockOnOpenChange} />)
      expect(await screen.findByText(/not available yet/i)).toBeTruthy()
    })
  })

  it("calls onOpenChange when Cancel button is clicked", async () => {
    render(
      <JobDetailDialog
        job={mockJob}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    const cancelButton = screen.getByText("Cancel")
    await user.click(cancelButton)
    expect(mockOnOpenChange).toHaveBeenCalledWith(false)
  })

  it("navigates to apply page when Apply button is clicked", async () => {
    render(
      <JobDetailDialog
        job={mockJob}
        open={true}
        onOpenChange={mockOnOpenChange}
      />
    )
    const applyLink = screen.getByRole("link", { name: /apply/i })
    expect(applyLink.getAttribute("href")).toBe("/open-jobs/job-1/apply-job")
  })
})