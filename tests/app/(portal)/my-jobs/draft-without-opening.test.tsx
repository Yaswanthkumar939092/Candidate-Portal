import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import MyJobsPage from "@/app/(portal)/my-jobs/page"
import { useAuth } from "@/lib/contexts/auth-context"
import { useApplicantStatus } from "@/lib/hooks/useApplicantStatus"
import { useGetAllDrafts, useDeleteDraftJobApplicant, useJobOpening } from "@/lib/hooks/useJobOpening"
import { useGetSavedJobs, useToggleSavedJob } from "@/lib/hooks/useSavedJobs"

// A draft made from an email to the hiring address has no Job Opening (OPS-1098): Resume Application used to
// go to /open-jobs/null/apply-job. The candidate now chooses a job first.
const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/contexts/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/lib/hooks/useApplicantStatus", () => ({ useApplicantStatus: vi.fn() }))
vi.mock("@/lib/hooks/useJobOpening", () => ({
  useGetAllDrafts: vi.fn(),
  useDeleteDraftJobApplicant: vi.fn(),
  useJobOpening: vi.fn(),
}))
vi.mock("@/lib/hooks/useSavedJobs", () => ({ useGetSavedJobs: vi.fn(), useToggleSavedJob: vi.fn() }))
vi.mock("@/lib/careers/milestone", () => ({ SAVED_AND_DRAFTS_ENABLED: true }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const deleteMutate = vi.fn()

function setDrafts(drafts: unknown[]) {
  vi.mocked(useGetAllDrafts).mockReturnValue({ data: { data: drafts }, isLoading: false, refetch: vi.fn() } as any)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@example.invalid" } } as any)
  vi.mocked(useApplicantStatus).mockReturnValue({ data: { name: "C", applications: [] }, isLoading: false, error: null } as any)
  vi.mocked(useDeleteDraftJobApplicant).mockReturnValue({ mutate: deleteMutate, isPending: false } as any)
  vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: [] }, isLoading: false } as any)
  vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any)
  vi.mocked(useJobOpening).mockReturnValue({
    data: {
      openings: [
        { name: "EVERGREEN-ERPNEXT-CONSULTANT", job_title: "ERPNext Consultant", location: "Pune", company: "Hybrowlabs" },
        { name: "QA-INTERN", job_title: "QA Intern", location: "Remote" },
      ],
    },
    isLoading: false,
  } as any)
})

async function openDrafts() {
  render(<MyJobsPage />)
  await userEvent.click(screen.getByRole("button", { name: /Draft Applications/ }))
}

describe("a draft with no job opening (OPS-1098)", () => {
  it("offers Choose a job instead of a link to /open-jobs/null/apply-job", async () => {
    setDrafts([{ name: "HR-APP-1", job_opening: null, job_title: null, progress: { percentage: 8 } }])
    await openDrafts()
    expect(screen.getByText("Application started from your email")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Choose a job/ })).toBeInTheDocument()
    expect(document.querySelector('a[href*="null"]')).toBeNull()
    expect(screen.queryByRole("link", { name: /Resume Application/ })).toBeNull()
  })

  it("lists the open jobs and goes to the apply page of the one picked", async () => {
    setDrafts([{ name: "HR-APP-1", job_opening: null, progress: { percentage: 8 } }])
    await openDrafts()
    await userEvent.click(screen.getByRole("button", { name: /Choose a job/ }))
    expect(screen.getByText("Which job are you applying for?")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("option", { name: /ERPNext Consultant/ }))
    expect(push).toHaveBeenCalledWith("/open-jobs/EVERGREEN-ERPNEXT-CONSULTANT/apply-job")
  })

  it("does not offer Discard for a draft with no opening (it is HR's intake record)", async () => {
    setDrafts([{ name: "HR-APP-1", job_opening: null, progress: { percentage: 8 } }])
    await openDrafts()
    expect(screen.queryByRole("button", { name: /Discard Draft/ })).toBeNull()
  })

  it("still discards a draft that has an opening", async () => {
    setDrafts([{ name: "HR-APP-2", job_opening: "QA-INTERN", job_title: "QA Intern", progress: { percentage: 30 } }])
    await openDrafts()
    fireEvent.click(screen.getByRole("button", { name: /Discard Draft/ }))
    expect(deleteMutate.mock.calls[0][0]).toEqual({ email: "candidate@example.invalid", jobId: "QA-INTERN" })
  })

  it("keeps Resume Application for a draft that has an opening", async () => {
    setDrafts([{ name: "HR-APP-2", job_opening: "QA-INTERN", job_title: "QA Intern", progress: { percentage: 30 } }])
    await openDrafts()
    expect(screen.getByRole("link", { name: /Resume Application/ }).getAttribute("href")).toBe("/open-jobs/QA-INTERN/apply-job")
    expect(screen.queryByRole("button", { name: /Choose a job/ })).toBeNull()
  })
})