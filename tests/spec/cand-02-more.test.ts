import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import * as proxy from "@/app/backend/[...path]/route"
import { GET as healthGet } from "@/app/api/health/route"
import { featureFlagsService } from "@/lib/services/feature-flags"
import { fileUploadService } from "@/lib/services/uploadProofFile"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("/backend proxy configuration guard", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn())
  })

  // Spec: CAND-02-A3.3A (docs/spec/clauses/02-api-client-and-backend-contract.md#cand-02-a3-3a)
  // Characterization: pins current behaviour, not endorsed.
  it("answers 503 with a fixed body and makes no upstream call when FRAPPE_BASE_URL is unset, has credentials, a query, a path, or a non-http scheme, and ignores NEXT_PUBLIC_FRAPPE_URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_FRAPPE_URL", "http://public.example.invalid")
    for (const bad of ["", "ftp://frappe.example.invalid", "http://u:p@frappe.example.invalid", "http://frappe.example.invalid/sub", "http://frappe.example.invalid/?a=1", "http://frappe.example.invalid/#h"]) {
      vi.stubEnv("FRAPPE_BASE_URL", bad)
      const res = await proxy.GET(new NextRequest("http://portal.example.invalid/backend/api/method/recruitment.api.v1.candidate.list_openings"), { params: Promise.resolve({ path: ["api", "method", "recruitment.api.v1.candidate.list_openings"] }) })
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: "Backend unavailable" })
    }
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("health route", () => {
  // Spec: CAND-02-A4.1A (docs/spec/clauses/02-api-client-and-backend-contract.md#cand-02-a4-1a)
  // Characterization: pins current behaviour, not endorsed.
  it("sends Cache-Control no-store and is force-dynamic", async () => {
    const res = healthGet()
    expect(res.headers.get("cache-control")).toBe("no-store")
    const route = await import("@/app/api/health/route")
    expect(route.dynamic).toBe("force-dynamic")
  })
})

describe("feature-flag client service", () => {
  // Spec: CAND-02-A4.2A (docs/spec/clauses/02-api-client-and-backend-contract.md#cand-02-a4-2a)
  // Characterization: pins current behaviour, not endorsed.
  it("throws an Error carrying the status text when /api/candidate-feature-flags answers not ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, statusText: "Internal Server Error" }))
    await expect(featureFlagsService.getFeatureFlags()).rejects.toThrow("Feature flags request failed: Internal Server Error")
  })
})

describe("file upload through FrappeAPI", () => {
  // Spec: CAND-02-A1.4A (docs/spec/clauses/02-api-client-and-backend-contract.md#cand-02-a1-4a)
  // Characterization: pins current behaviour, not endorsed.
  it("fileUploadService passes its docName in the doctype form field and sends no docname field, because it calls uploadFile(file, '', docName, doctype)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ message: { file_url: "/files/a.txt", name: "FILE-TEST-1" } }) })
    vi.stubGlobal("fetch", fetchMock)
    vi.spyOn(console, "log").mockImplementation(() => {})
    await fileUploadService.uploadFile(new File(["x"], "a.txt"), "Job Applicant", "HR-APP-TEST-1")
    const form = fetchMock.mock.calls[0][1].body as FormData
    expect(fetchMock.mock.calls[0][0]).toBe("/backend/api/method/upload_file")
    expect(form.get("doctype")).toBe("HR-APP-TEST-1")
    expect(form.has("docname")).toBe(false)
    expect(form.get("file")).toBeInstanceOf(File)
  })
})
