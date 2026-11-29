import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { DraftApplicationAlert } from "@/components/home/draft-application-alert"
import { refreshDraftsCache } from "@/lib/hooks/useJobOpening"
import { draftJobApplicantService } from "@/lib/services/jobOpeningService"

// OPS-1112: with the real drafts hook and cache, Home must not draw a draft that was just submitted or
// discarded while the reply to its new read is still on the way. Rule A9.9 and case CAND-04-A9.8D are in
// docs/spec/clauses/04-dashboard.md.
vi.mock("@/lib/careers/milestone", () => ({ SAVED_AND_DRAFTS_ENABLED: true }))
vi.mock("@/lib/services/jobOpeningService", () => ({
  JobOpeningService: {},
  jobApplicationService: {},
  draftJobApplicantService: { getAllDrafts: vi.fn(), deleteDraftJobApplicant: vi.fn() },
}))

const EMAIL = "candidate@example.invalid"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("Home: draft alert after a draft changed (OPS-1112)", () => {
  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.8D (docs/spec/clauses/04-dashboard.md#cand-04-a9-8d)
  it("does not draw a draft that was just submitted or discarded while the new read is pending", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    // The candidate saw this draft earlier, then left Home (no observer), then submitted or discarded it.
    client.setQueryData(["all-drafts", EMAIL], { data: [{ name: "HR-APP-1", job_opening: "QA-INTERN" }] })
    refreshDraftsCache(client)

    // Back on Home: the read is still pending.
    vi.mocked(draftJobApplicantService.getAllDrafts).mockReturnValue(new Promise(() => {}))
    const { container } = render(
      <QueryClientProvider client={client}>
        <DraftApplicationAlert email={EMAIL} />
      </QueryClientProvider>,
    )
    expect(screen.queryByRole("alert")).toBeNull()
    expect(container).toBeEmptyDOMElement()
    expect(draftJobApplicantService.getAllDrafts).toHaveBeenCalledWith(EMAIL)
  })
})
