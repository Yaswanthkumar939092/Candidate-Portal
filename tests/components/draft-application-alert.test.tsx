import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { DraftApplicationAlert } from "@/components/home/draft-application-alert"
import { useGetAllDrafts } from "@/lib/hooks/useJobOpening"

// OPS-1110: Home shows an alert when the candidate has an application waiting in Draft.
// The rules (A9) and cases (CAND-04-A9.*) are in docs/spec/clauses/04-dashboard.md.
const flag = vi.hoisted(() => ({ enabled: true }))
vi.mock("@/lib/careers/milestone", () => ({
  get SAVED_AND_DRAFTS_ENABLED() {
    return flag.enabled
  },
}))
vi.mock("@/lib/hooks/useJobOpening", () => ({ useGetAllDrafts: vi.fn() }))

const EMAIL = "candidate@example.invalid"
const DRAFT = { name: "HR-APP-1", job_opening: "QA-INTERN", job_title: "QA Intern" }
const EMAIL_DRAFT = { name: "HR-APP-2", job_opening: null, job_title: null }

function setDrafts(
  drafts: unknown[] | undefined,
  state: { isLoading?: boolean; isError?: boolean } = {},
) {
  vi.mocked(useGetAllDrafts).mockReturnValue({
    data: drafts === undefined ? undefined : { data: drafts },
    isLoading: state.isLoading ?? false,
    isError: state.isError ?? false,
  } as any)
}

beforeEach(() => {
  vi.clearAllMocks()
  flag.enabled = true
})

describe("Home: draft application alert (OPS-1110)", () => {
  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.1A (docs/spec/clauses/04-dashboard.md#cand-04-a9-1a)
  it("shows nothing when the candidate has no draft", () => {
    setDrafts([])
    const { container } = render(<DraftApplicationAlert email={EMAIL} />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.1B (docs/spec/clauses/04-dashboard.md#cand-04-a9-1b)
  it("shows nothing while the drafts load, and nothing when the request fails", () => {
    setDrafts(undefined, { isLoading: true })
    const loading = render(<DraftApplicationAlert email={EMAIL} />)
    expect(loading.container).toBeEmptyDOMElement()
    loading.unmount()

    setDrafts(undefined, { isError: true })
    const failed = render(<DraftApplicationAlert email={EMAIL} />)
    expect(failed.container).toBeEmptyDOMElement()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.1C (docs/spec/clauses/04-dashboard.md#cand-04-a9-1c)
  it("asks for no drafts and shows nothing with no e-mail or with drafts switched off", () => {
    setDrafts(undefined)
    const noEmail = render(<DraftApplicationAlert email="" />)
    expect(noEmail.container).toBeEmptyDOMElement()
    expect(useGetAllDrafts).toHaveBeenLastCalledWith("")
    noEmail.unmount()

    flag.enabled = false
    setDrafts([DRAFT])
    render(<DraftApplicationAlert email={EMAIL} />)
    expect(useGetAllDrafts).toHaveBeenLastCalledWith("")
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.2A (docs/spec/clauses/04-dashboard.md#cand-04-a9-2a)
  it("names the job and links to its apply page for one draft with an opening", () => {
    setDrafts([DRAFT])
    render(<DraftApplicationAlert email={EMAIL} />)
    expect(useGetAllDrafts).toHaveBeenLastCalledWith(EMAIL)
    expect(screen.getByRole("alert")).toHaveTextContent("You have an application waiting to be completed.")
    expect(screen.getByText("QA Intern")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Continue application/ })).toHaveAttribute(
      "href",
      "/open-jobs/QA-INTERN/apply-job",
    )
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.2B (docs/spec/clauses/04-dashboard.md#cand-04-a9-2b)
  it("encodes the opening id in the link and falls back to the id when the draft has no title", () => {
    setDrafts([{ name: "HR-APP-3", job_opening: "ERPNext Consultant/Pune?x#y" }])
    render(<DraftApplicationAlert email={EMAIL} />)
    expect(screen.getByText("ERPNext Consultant/Pune?x#y")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Continue application/ })).toHaveAttribute(
      "href",
      "/open-jobs/ERPNext%20Consultant%2FPune%3Fx%23y/apply-job",
    )
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.3A (docs/spec/clauses/04-dashboard.md#cand-04-a9-3a)
  it("opens Draft Applications, not a job link, for one draft with no usable opening", () => {
    const openings: unknown[] = [null, "", "   ", "null", "NULL", "Null", " None ", "undefined", "UNDEFINED", undefined]
    for (const opening of openings) {
      setDrafts([{ name: "HR-APP-2", job_opening: opening, job_title: "Should not be shown" }])
      const { unmount } = render(<DraftApplicationAlert email={EMAIL} />)
      const link = screen.getByRole("link", { name: /View drafts/ })
      expect(link).toHaveAttribute("href", "/my-jobs?tab=drafts")
      expect(link.getAttribute("href")).not.toMatch(/null|undefined|open-jobs/)
      expect(screen.getByRole("alert")).toHaveTextContent("You have an application waiting to be completed.")
      expect(screen.queryByText("Should not be shown")).toBeNull()
      unmount()
    }
  })
  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.4A (docs/spec/clauses/04-dashboard.md#cand-04-a9-4a)
  it("says how many and opens Draft Applications for several drafts", () => {
    setDrafts([DRAFT, EMAIL_DRAFT, { name: "HR-APP-4", job_opening: "OTHER" }])
    render(<DraftApplicationAlert email={EMAIL} />)
    expect(screen.getByRole("alert")).toHaveTextContent("You have 3 applications waiting to be completed.")
    expect(screen.getByRole("link", { name: /View drafts/ })).toHaveAttribute("href", "/my-jobs?tab=drafts")
    expect(screen.queryByText("QA Intern")).toBeNull()
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.5A (docs/spec/clauses/04-dashboard.md#cand-04-a9-5a)
  it("is an alert whose button can be reached and used with the keyboard", async () => {
    setDrafts([DRAFT])
    render(<DraftApplicationAlert email={EMAIL} />)
    expect(screen.getByRole("alert")).toBeInTheDocument()
    await userEvent.tab()
    expect(screen.getByRole("link", { name: /Continue application/ })).toHaveFocus()
  })

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.6A (docs/spec/clauses/04-dashboard.md#cand-04-a9-6a)
  it("shows nothing when the reply has no list of drafts", () => {
    vi.mocked(useGetAllDrafts).mockReturnValue({ data: { data: null }, isLoading: false, isError: false } as any)
    const { container } = render(<DraftApplicationAlert email={EMAIL} />)
    expect(container).toBeEmptyDOMElement()
  })
})
