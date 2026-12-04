import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

// The pre-offer form of the Action Center (OPS-1018): its Attach fields and Attach table cells upload through
// the session-scoped pre-offer method, with the applicant the form belongs to, never the generic upload_file.
vi.mock("@/lib/contexts/pre-offer-context", () => ({
  usePreOffer: () => ({ setStepData: vi.fn(), applicantId: "HR-APP-TEST-1" }),
}))

import { PreOfferStep } from "@/components/pre-offer-form/DynamicField"

const fetchMock = vi.fn()

function Form({ fields }: { fields: any[] }) {
  const methods = useForm({ defaultValues: {} })
  const tab = { tab: "Documents", sections: [{ section: "Documents", fields }] }
  return (
    <QueryClientProvider client={new QueryClient()}>
      <PreOfferStep tab={tab as any} stepKey="k" currentStep={0} totalSteps={1} onNext={() => {}} onPrev={() => {}} methods={methods} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ message: { success: true, data: { file_url: "/private/files/x.pdf", file_name: "x.pdf" } } }),
  })
  vi.stubGlobal("fetch", fetchMock)
})

describe("pre-offer form uploads (OPS-1018)", () => {
  it("uploads an Attach field through the pre-offer method with the applicant", async () => {
    const { container } = render(
      <Form fields={[{ fieldname: "custom_pancard_", label: "Pancard", fieldtype: "Attach", reqd: 0, is_mandatory: 0 }]} />,
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(input.accept).toContain(".docx")
    await userEvent.upload(input, new File(["%PDF-1.4"], "pan.pdf", { type: "application/pdf" }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain("recruitment.api.channels.pre_offer.upload_pre_offer_file")
    expect(url).not.toMatch(/\/api\/method\/upload_file/)
    const body = init.body as FormData
    expect(body.get("job_applicant")).toBe("HR-APP-TEST-1")
    expect(body.get("fieldname")).toBe("custom_pancard_")
  })
})