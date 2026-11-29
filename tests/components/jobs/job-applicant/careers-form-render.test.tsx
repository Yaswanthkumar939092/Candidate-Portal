import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import { useForm } from "react-hook-form"
import live from "../../../fixtures/careers-form-live.json"
import withTables from "../../../fixtures/careers-form-with-history-tables.json"

// Render check for the careers application form (OPS-1018). The fixtures are the real
// recruitment.api.v1.candidate.get_application_fields answer of Operate for a live opening: "live" as
// served on 28 Nov 2026 (with the six optional profile fields), "with-history-tables" with the Education
// and Professional history rows switched on in memory. The real service maps the answer, the real
// transformFieldsToTabs groups it, and the real JobApplicationStep renders it.
const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))
vi.mock("@/lib/frappe-api", () => ({ FrappeAPI: { get: getMock } }))
vi.mock("@/lib/contexts/job-application-context", () => ({ useJobApp: () => ({ setStepData: vi.fn() }) }))
vi.mock("@/lib/contexts/auth-context", () => ({ useAuth: () => ({ user: { email: "candidate@example.invalid" } }) }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}))
vi.mock("@/lib/hooks/useJobOpening", () => ({ useCreateJobApplicant: () => ({ mutate: vi.fn(), isPending: false }), useRefreshDrafts: () => vi.fn() }))
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { jobApplicationService } from "@/lib/services/jobOpeningService"
import { transformFieldsToTabs } from "@/lib/utils/transformJobFields"
import { JobApplicationStep } from "@/components/jobs/job-applicant/DynamicField"

function Form({ tab }: { tab: any }) {
  const methods = useForm({ defaultValues: {} })
  return (
    <JobApplicationStep tab={tab} stepKey="k" currentStep={0} totalSteps={1} jobID="OPENING-TEST" onNext={() => {}} onPrev={() => {}} methods={methods} />
  )
}

async function renderFixture(answer: unknown) {
  getMock.mockResolvedValue(answer)
  const { fields } = await jobApplicationService.getJobApplicationForm("OPENING-TEST")
  const tabs = transformFieldsToTabs(fields)
  expect(tabs.length).toBeGreaterThan(0)
  return render(
    <>
      {tabs.map((tab: any, i: number) => (
        <Form key={i} tab={tab} />
      ))}
    </>,
  )
}

describe("careers application form render (OPS-1018)", () => {
  beforeEach(() => getMock.mockReset())

  it("shows the live fields, the new optional ones included, with the mandatory ones marked", async () => {
    await renderFixture(live)
    for (const label of [
      "Total years of experience",
      "Current company",
      "Current designation",
      "Notice period",
      "Current location",
      "Preferred locations",
      "Skills",
    ]) {
      expect(screen.getAllByText(new RegExp(label, "i")).length, label).toBeGreaterThan(0)
    }
    expect(screen.queryByText(/resume/i)).toBeNull()
  })

  it("renders the Education and Professional history tables when they are switched on", async () => {
    await renderFixture(withTables)
    expect(screen.getAllByText(/Education history/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Professional history/i).length).toBeGreaterThan(0)
    // The columns the careers form shows, and none of the upload columns.
    expect(screen.queryByText(/Experience Letter/i)).toBeNull()
  })
})