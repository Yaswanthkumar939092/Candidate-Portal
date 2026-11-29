import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import MyJobsPage from "@/app/(portal)/my-jobs/page"
import { useAuth } from "@/lib/contexts/auth-context"
import { useApplicantStatus } from "@/lib/hooks/useApplicantStatus"
import { useGetAllDrafts, useDeleteDraftJobApplicant } from "@/lib/hooks/useJobOpening"
import { useGetSavedJobs, useToggleSavedJob } from "@/lib/hooks/useSavedJobs"

// OPS-1107: My Jobs opens on Draft Applications when there are no applied jobs but at least one draft.
// The criteria (TAB-1 to TAB-8) are in docs/spec/features/my-jobs-default-tab.md.
const search = vi.hoisted(() => ({ value: "" }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock("@/lib/contexts/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/lib/hooks/useApplicantStatus", () => ({ useApplicantStatus: vi.fn() }))
vi.mock("@/lib/hooks/useJobOpening", () => ({
  useGetAllDrafts: vi.fn(),
  useDeleteDraftJobApplicant: vi.fn(),
  useJobOpening: vi.fn(() => ({ data: { openings: [] }, isLoading: false })),
}))
vi.mock("@/lib/hooks/useSavedJobs", () => ({ useGetSavedJobs: vi.fn(), useToggleSavedJob: vi.fn() }))
vi.mock("@/lib/careers/milestone", () => ({ SAVED_AND_DRAFTS_ENABLED: true }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/components/my-jobs/applied-jobs-timeline", () => ({
  AppliedJobsTimeline: () => <div>Applied jobs timeline</div>,
}))

const DRAFT = { name: "HR-APP-2", job_opening: "QA-INTERN", job_title: "QA Intern", progress: { percentage: 30 } }
const APPLICATION = { id: "app-1" }
const SAVED = { name: "HR-OPN-1", job_title: "Saved Developer Job", company: "Test Corp", skills: [] }

type Setup = {
  applications?: unknown[]
  drafts?: unknown[]
  saved?: unknown[]
  applicantLoading?: boolean
  draftsLoading?: boolean
  applicantError?: Error
  draftsFailed?: boolean
}

function setup(opts: Setup) {
  vi.mocked(useApplicantStatus).mockReturnValue({
    data: opts.applicantError ? undefined : { data: { name: "C", applications: opts.applications ?? [] } },
    isLoading: opts.applicantLoading ?? false,
    error: opts.applicantError ?? null,
  } as any)
  vi.mocked(useGetAllDrafts).mockReturnValue({
    data: opts.draftsFailed ? undefined : { data: opts.drafts ?? [] },
    isLoading: opts.draftsLoading ?? false,
    isError: opts.draftsFailed ?? false,
    refetch: vi.fn(),
  } as any)
  vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: opts.saved ?? [] }, isLoading: false } as any)
}

beforeEach(() => {
  vi.clearAllMocks()
  search.value = ""
  vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@example.invalid" } } as any)
  vi.mocked(useDeleteDraftJobApplicant).mockReturnValue({ mutate: vi.fn(), isPending: false } as any)
  vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any)
})

describe("My Jobs default tab (OPS-1107)", () => {
  // Criterion: TAB-1 (docs/spec/features/my-jobs-default-tab.md#tab-1)
  it("opens on Draft Applications when there are no applied jobs and one draft", () => {
    setup({ drafts: [DRAFT] })
    render(<MyJobsPage />)
    expect(screen.getByText("QA Intern")).toBeInTheDocument()
    expect(screen.queryByText("No Applications Yet")).toBeNull()
  })

  // Criterion: TAB-2 (docs/spec/features/my-jobs-default-tab.md#tab-2)
  it("opens on Applied Jobs when there is an application, even with a draft", () => {
    setup({ applications: [APPLICATION], drafts: [DRAFT] })
    render(<MyJobsPage />)
    expect(screen.queryByText("QA Intern")).toBeNull()
    expect(screen.getByText("Applied jobs timeline")).toBeInTheDocument()
  })

  // Criterion: TAB-2 (docs/spec/features/my-jobs-default-tab.md#tab-2)
  it("opens on Applied Jobs when there is an application and no draft", () => {
    setup({ applications: [APPLICATION] })
    render(<MyJobsPage />)
    expect(screen.getByText("Applied jobs timeline")).toBeInTheDocument()
  })

  // Criterion: TAB-3 (docs/spec/features/my-jobs-default-tab.md#tab-3)
  it("opens on Applied Jobs (empty state) when there are neither applications nor drafts", () => {
    setup({})
    render(<MyJobsPage />)
    expect(screen.getByText("No Applications Yet")).toBeInTheDocument()
  })

  // Criterion: TAB-4 (docs/spec/features/my-jobs-default-tab.md#tab-4)
  it("does not switch to drafts while the applications are still loading", () => {
    setup({ drafts: [DRAFT], applicantLoading: true })
    render(<MyJobsPage />)
    expect(screen.getByText("Loading your applications…")).toBeInTheDocument()
    expect(screen.queryByText("QA Intern")).toBeNull()
  })

  // Criterion: TAB-4 (docs/spec/features/my-jobs-default-tab.md#tab-4)
  it("does not switch to drafts while the drafts are still loading", () => {
    setup({ draftsLoading: true })
    render(<MyJobsPage />)
    expect(screen.getByText("No Applications Yet")).toBeInTheDocument()
    expect(screen.queryByText("QA Intern")).toBeNull()
  })

  // Criterion: TAB-4 (docs/spec/features/my-jobs-default-tab.md#tab-4)
  it("switches to drafts once loading finishes, with no click", () => {
    setup({ drafts: [DRAFT], applicantLoading: true })
    const { rerender } = render(<MyJobsPage />)
    setup({ drafts: [DRAFT] })
    rerender(<MyJobsPage />)
    expect(screen.getByText("QA Intern")).toBeInTheDocument()
  })

  // Criterion: TAB-5 (docs/spec/features/my-jobs-default-tab.md#tab-5)
  it("keeps the tab the candidate picked when the lists change afterwards", async () => {
    setup({ applicantLoading: true, drafts: [DRAFT] })
    const { rerender } = render(<MyJobsPage />)
    await userEvent.click(screen.getByRole("button", { name: /Applied Jobs/ }))
    setup({ drafts: [DRAFT] })
    rerender(<MyJobsPage />)
    expect(screen.getByText("No Applications Yet")).toBeInTheDocument()
    expect(screen.queryByText("QA Intern")).toBeNull()
  })

  // Criterion: TAB-5 (docs/spec/features/my-jobs-default-tab.md#tab-5)
  it("keeps Saved Jobs, picked on the default tab, when a refetch brings applications", async () => {
    setup({ drafts: [DRAFT], saved: [SAVED] })
    const { rerender } = render(<MyJobsPage />)
    await userEvent.click(screen.getByRole("button", { name: /Saved Jobs/ }))
    expect(screen.getByText("Saved Developer Job")).toBeInTheDocument()
    setup({ applications: [APPLICATION], drafts: [], saved: [SAVED] })
    rerender(<MyJobsPage />)
    expect(screen.getByText("Saved Developer Job")).toBeInTheDocument()
  })

  // Criterion: TAB-6 (docs/spec/features/my-jobs-default-tab.md#tab-6)
  it("does not make Saved Jobs the default when there are no applications or drafts", () => {
    setup({ saved: [SAVED] })
    render(<MyJobsPage />)
    expect(screen.getByText("No Applications Yet")).toBeInTheDocument()
    expect(screen.queryByText("Saved Developer Job")).toBeNull()
  })

  // Criterion: TAB-7 (docs/spec/features/my-jobs-default-tab.md#tab-7)
  it("stays on Applied Jobs and shows the error when the applications request fails, even with a draft", () => {
    setup({ drafts: [DRAFT], applicantError: new Error("boom") })
    render(<MyJobsPage />)
    expect(screen.getByText(/Could not load applications: boom/)).toBeInTheDocument()
    expect(screen.queryByText("QA Intern")).toBeNull()
  })

  // Criterion: TAB-7 (docs/spec/features/my-jobs-default-tab.md#tab-7)
  it("stays on Applied Jobs when the drafts request fails", () => {
    setup({ draftsFailed: true })
    render(<MyJobsPage />)
    expect(screen.getByText("No Applications Yet")).toBeInTheDocument()
  })

  // Criterion: TAB-9 (docs/spec/features/my-jobs-default-tab.md#tab-9)
  it("opens on Draft Applications for ?tab=drafts even when there is an application", () => {
    search.value = "tab=drafts"
    setup({ applications: [APPLICATION], drafts: [DRAFT] })
    render(<MyJobsPage />)
    expect(screen.getByText("QA Intern")).toBeInTheDocument()
    expect(screen.queryByText("Applied jobs timeline")).toBeNull()
  })

  // Criterion: TAB-9 (docs/spec/features/my-jobs-default-tab.md#tab-9)
  it("opens on Draft Applications for ?tab=drafts while the lists are still loading", () => {
    search.value = "tab=drafts"
    setup({ drafts: [DRAFT], applicantLoading: true, draftsLoading: true })
    render(<MyJobsPage />)
    expect(screen.getByText("Loading draft applications...")).toBeInTheDocument()
  })

  // Criterion: TAB-9 (docs/spec/features/my-jobs-default-tab.md#tab-9)
  it("lets a click beat ?tab=drafts, and ignores any other tab value", async () => {
    search.value = "tab=drafts"
    setup({ applications: [APPLICATION], drafts: [DRAFT] })
    const { unmount } = render(<MyJobsPage />)
    await userEvent.click(screen.getByRole("button", { name: /Applied Jobs/ }))
    expect(screen.getByText("Applied jobs timeline")).toBeInTheDocument()
    unmount()
    search.value = "tab=saved"
    render(<MyJobsPage />)
    expect(screen.getByText("Applied jobs timeline")).toBeInTheDocument()
    expect(screen.queryByText("QA Intern")).toBeNull()
  })
})
