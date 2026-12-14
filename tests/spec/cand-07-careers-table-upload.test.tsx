import { describe, it, expect, vi, beforeEach } from "vitest"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { render, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

// The careers application form's table cells (e.g. the experience letter of Previous Work Experience)
// upload through the session-scoped careers method, like its top-level Attach fields. Frappe's generic
// upload_file is not forwarded by the /backend proxy (SPEC-CAND-02 A3.9), so a cell that fell back to it
// answered 404 "Not found" and showed "Upload failed. Please try again."

vi.mock("@/lib/contexts/job-application-context", () => ({ useJobApp: () => ({ setStepData: vi.fn() }) }))
vi.mock("@/lib/hooks/useJobOpening", () => ({
  useCreateJobApplicant: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshDrafts: () => vi.fn(),
}))
vi.mock("@/lib/contexts/auth-context", () => ({ useAuth: () => ({ user: { email: "candidate@example.invalid" } }) }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}))

import { JobApplicationStep } from "@/components/jobs/job-applicant/DynamicField"

const fetchMock = vi.fn()

const TABLE = {
  fieldname: "custom_previous_work_experience",
  label: "Previous Work Experience",
  fieldtype: "Table",
  options: "Employee External Work History",
  reqd: 0,
  child_fields: [
    { fieldname: "company_name", label: "Company", fieldtype: "Data" },
    { fieldname: "custom_experience_letter", label: "Experience Letter", fieldtype: "Attach" },
  ],
}

function Form() {
  const methods = useForm({ defaultValues: { [TABLE.fieldname]: [{ company_name: "", custom_experience_letter: "" }] } })
  const tab = { tab: "Professional Details", sections: [{ section: "Details", fields: [TABLE] }] }
  return (
    <QueryClientProvider client={new QueryClient()}>
      <JobApplicationStep
        tab={tab as any}
        stepKey="k"
        currentStep={0}
        totalSteps={2}
        jobID="HR-OPN-TEST-0001"
        onNext={() => {}}
        onPrev={() => {}}
        methods={methods}
      />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ message: { success: true, data: { file_url: "/private/files/letter.pdf", file_name: "letter.pdf" } } }),
  })
  vi.stubGlobal("fetch", fetchMock)
})

describe("careers form table-cell upload", () => {
  // Spec: CAND-07-A12.3A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-3a)
  // Characterization: pins current behaviour, not endorsed.
  it("uploads an Attach cell of a table through the careers method with the column and the opening", async () => {
    const { container } = render(<Form />)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(input).not.toBeNull()
    expect(input.accept).toBe(".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg")
    await userEvent.upload(input, new File(["%PDF-1.4"], "letter.pdf", { type: "application/pdf" }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain("recruitment.api.channels.careers.upload_application_file")
    expect(url).not.toMatch(/\/api\/method\/upload_file/)
    expect(init.method).toBe("POST")
    const body = init.body as FormData
    expect(body.get("fieldname")).toBe("custom_experience_letter")
    expect(body.get("job_opening")).toBe("HR-OPN-TEST-0001")
  })
})

// Every candidate form passes its own session-scoped `upload` to FileUploadField. Without it the field falls
// back to the shared uploader (Frappe's generic upload_file), which the proxy refuses. This guard fails when a
// new FileUploadField is added without one.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

describe("FileUploadField upload wiring", () => {
  // Spec: CAND-07-A12.3B (docs/spec/clauses/07-services-and-hooks.md#cand-07-a12-3b)
  // Characterization: pins current behaviour, not endorsed.
  it("passes an upload prop at every FileUploadField use in components and app", () => {
    const root = process.cwd()
    const missing: string[] = []
    let uses = 0
    for (const file of [...sourceFiles(join(root, "components")), ...sourceFiles(join(root, "app"))]) {
      const text = readFileSync(file, "utf8")
      for (const match of text.matchAll(/<FileUploadField\b([\s\S]*?)\/>/g)) {
        uses += 1
        if (!/\bupload=\{/.test(match[1])) {
          const line = text.slice(0, match.index).split("\n").length
          missing.push(`${relative(root, file)}:${line}`)
        }
      }
    }
    expect(uses).toBeGreaterThan(0)
    expect(missing).toEqual([])
  })
})
