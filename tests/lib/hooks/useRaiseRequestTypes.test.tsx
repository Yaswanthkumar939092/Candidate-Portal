import { describe, it, expect, vi, beforeEach } from "vitest"
import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useRaiseRequestTypes } from "@/lib/hooks/useAcationCenter"
import { RaiseRequestTypeService } from "@/lib/services/action-center"
import { FALLBACK_REQUEST_TYPES } from "@/lib/action-center-labels"

vi.mock("@/lib/services/action-center", () => ({
  ActionCenterDataService: {},
  ActionCenterMyRequestService: {},
  CandidateRaiseRequestService: {},
  RaiseRequestTypeService: { getRequestTypes: vi.fn() },
}))

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return Wrapper
}

describe("useRaiseRequestTypes", () => {
  beforeEach(() => vi.clearAllMocks())

  // Spec: CAND-07-A10.6A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-6a)
  it("loads the types only once the dialog is open, and returns HR's list", async () => {
    vi.mocked(RaiseRequestTypeService.getRequestTypes).mockResolvedValue([{ value: "Bank Details", label: "Bank Details" }])
    const Wrapper = wrapper()

    const closed = renderHook(() => useRaiseRequestTypes(false), { wrapper: Wrapper })
    expect(closed.result.current).toEqual({ types: [], isLoading: false })
    expect(RaiseRequestTypeService.getRequestTypes).not.toHaveBeenCalled()

    const open = renderHook(() => useRaiseRequestTypes(true), { wrapper: Wrapper })
    expect(open.result.current.isLoading).toBe(true)
    await waitFor(() => expect(open.result.current.types).toEqual([{ value: "Bank Details", label: "Bank Details" }]))
    expect(open.result.current.isLoading).toBe(false)
    expect(RaiseRequestTypeService.getRequestTypes).toHaveBeenCalledTimes(1)
  })

  // Spec: CAND-07-A10.6B (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-6b)
  it("offers the built-in list when the types cannot be loaded, e.g. an older backend", async () => {
    vi.mocked(RaiseRequestTypeService.getRequestTypes).mockRejectedValue(new Error("Not found"))

    const { result } = renderHook(() => useRaiseRequestTypes(true), { wrapper: wrapper() })

    await waitFor(() => expect(result.current.types).toEqual(FALLBACK_REQUEST_TYPES))
    expect(result.current.isLoading).toBe(false)
  })

  it("passes an empty list through when HR has enabled no types", async () => {
    vi.mocked(RaiseRequestTypeService.getRequestTypes).mockResolvedValue([])

    const { result } = renderHook(() => useRaiseRequestTypes(true), { wrapper: wrapper() })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.types).toEqual([])
  })
})
