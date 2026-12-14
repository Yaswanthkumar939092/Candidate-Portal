import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { OpenJobFilterOptions } from "@/types/job";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { 
  useJobOpening, 
  useInfiniteJobOpenings,
  useOpenJobFilters,
  useCreateJobApplicant, 
  useGetAllDrafts,
  useDeleteDraftJobApplicant,
  useJobApplicationForm,
  useRefreshDrafts,
} from "@/lib/hooks/useJobOpening";
import { 
  JobOpeningService, 
  draftJobApplicantService, 
  jobApplicationService 
} from "@/lib/services/jobOpeningService";
import React from "react";

// Mock services
vi.mock("@/lib/services/jobOpeningService", () => ({
  JobOpeningService: { 
    getJobOpening: vi.fn(),
    getOpenJobFilters: vi.fn(),
    getCampusInviteOpenings: vi.fn(),
  },
  jobApplicationService: { submitApplication: vi.fn(), getJobApplicationForm: vi.fn() },
  draftJobApplicantService: { 
    getAllDrafts: vi.fn(),
    deleteDraftJobApplicant: vi.fn(),
  },
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe("useJobOpening Hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it("useJobOpening fetches data correctly", async () => {
    const mockData = [] as any;
    (JobOpeningService.getJobOpening as any).mockResolvedValue(mockData);

    const { result } = renderHook(() => useJobOpening({ page: 1, limit: 10 }), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockData);
    expect(JobOpeningService.getJobOpening).toHaveBeenCalledWith(1, 10, undefined, undefined, undefined);
  });

  it("useJobOpening fetches data with search term correctly", async () => {
    const mockData = [] as any;
    (JobOpeningService.getJobOpening as any).mockResolvedValue(mockData);

    const { result } = renderHook(
      () => useJobOpening({ page: 1, limit: 10, searchTerm: "developer" }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockData);
    expect(JobOpeningService.getJobOpening).toHaveBeenCalledWith(1, 10, "developer", undefined, undefined);
  });

  // OJF-4 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("useJobOpening passes the filters on and refetches when they change", async () => {
    (JobOpeningService.getJobOpening as any).mockResolvedValue({ openings: [] });
    const { result, rerender } = renderHook(
      ({ filters }: { filters: { country?: string } }) => useJobOpening({ page: 1, limit: 10, filters }),
      { wrapper, initialProps: { filters: { country: "India" } } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(JobOpeningService.getJobOpening).toHaveBeenLastCalledWith(1, 10, undefined, undefined, { country: "India" });
    rerender({ filters: { country: "Oman" } });
    await waitFor(() =>
      expect(JobOpeningService.getJobOpening).toHaveBeenLastCalledWith(1, 10, undefined, undefined, { country: "Oman" }),
    );
    expect(JobOpeningService.getJobOpening).toHaveBeenCalledTimes(2);
  });

  // Spec: CAND-07-A10.3A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3a)
  it("useJobOpening fetches campus invite openings correctly and maps job_opening to name", async () => {
    const mockRes = {
      success: true,
      data: {
        campus_invite: "CINV-2026-0001",
        openings: [
          {
            job_opening: "JOB-OPENING-0007",
            job_title: "Software Engineer",
          },
        ],
      },
    };
    (JobOpeningService.getCampusInviteOpenings as any).mockResolvedValue(mockRes);

    const { result } = renderHook(
      () => useJobOpening({ page: 1, limit: 10, campusInvite: "CINV-2026-0001", email: "test@test.com" }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      columns: [],
      search_filters: [],
      openings: [
        {
          job_opening: "JOB-OPENING-0007",
          job_title: "Software Engineer",
          name: "JOB-OPENING-0007",
        },
      ],
      pagination: {
        total: 1,
        page: 1,
        limit: 1,
        total_pages: 1,
        has_more: false,
      },
    });
    expect(JobOpeningService.getCampusInviteOpenings).toHaveBeenCalledWith("CINV-2026-0001", "test@test.com");
  });

  // PWHR-3057/3058: the filter bar must not vanish while the States of a newly chosen Country load.
  it("useOpenJobFilters keeps the previous options on screen while the next country's options load", async () => {
    const base: OpenJobFilterOptions = { location_enabled: true, skills_enabled: true, countries: ["India"], states: [], cities: [], skills: [] };
    const next = Promise.withResolvers<OpenJobFilterOptions>();
    vi.mocked(JobOpeningService.getOpenJobFilters)
      .mockResolvedValueOnce(base)
      .mockReturnValueOnce(next.promise);

    const { result, rerender } = renderHook(
      ({ country }: { country?: string }) => useOpenJobFilters({ country }),
      { wrapper, initialProps: { country: undefined as string | undefined } },
    );
    await waitFor(() => expect(result.current.data).toEqual(base));

    rerender({ country: "India" });
    expect(result.current.data).toEqual(base);
    expect(result.current.isPlaceholderData).toBe(true);

    await act(async () => next.resolve({ ...base, states: ["Maharashtra"] }));
    await waitFor(() => expect(result.current.data?.states).toEqual(["Maharashtra"]));
    expect(result.current.isPlaceholderData).toBe(false);
  });

  // Spec: CAND-07-A10.3B (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3b)
  it("useCreateJobApplicant calls service on mutate", async () => {
    const mockResponse = {
      status: "ok",
      name: "HR-APP-2026-00123",
      source: "Careers Page"
    };
    (jobApplicationService.submitApplication as any).mockResolvedValue(mockResponse);
    const { result } = renderHook(() => useCreateJobApplicant(), { wrapper });

    result.current.mutate({ opening: "job1", data: { name: "John" } } as any);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(vi.mocked(jobApplicationService.submitApplication).mock.calls[0][0]).toEqual({
      opening: "job1",
      data: { name: "John" }
    });
  });

  // Spec: CAND-07-A10.3C (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3c)
  it("useGetAllDrafts fetches all drafts", async () => {
    const mockDrafts = [{ id: "draft1" }];
    (draftJobApplicantService.getAllDrafts as any).mockResolvedValue(mockDrafts);

    const { result } = renderHook(() => useGetAllDrafts("test@example.com"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockDrafts);
  });

  it("useJobApplicationForm fetches form correctly", async () => {
    const mockForm = { fields: [{ label: "Name" }] };
    (jobApplicationService.getJobApplicationForm as any).mockResolvedValue(mockForm);

    const { result } = renderHook(() => useJobApplicationForm("job1", "test"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockForm);
    expect(jobApplicationService.getJobApplicationForm).toHaveBeenCalledWith("job1", undefined, undefined, undefined);
  });

  // Spec: CAND-07-A10.3D (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3d)
  it("useJobApplicationForm fetches form correctly with isCampus = true", async () => {
    const mockForm = { fields: [{ label: "Name" }] };
    (jobApplicationService.getJobApplicationForm as any).mockResolvedValue(mockForm);

    const { result } = renderHook(() => useJobApplicationForm("job1", "test", true), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockForm);
    expect(jobApplicationService.getJobApplicationForm).toHaveBeenCalledWith("job1", true, undefined, undefined);
  });

  describe("Mutation Callbacks", () => {
    let consoleLogSpy: any;
    let consoleErrorSpy: any;

    beforeEach(() => {
      consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      consoleLogSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    });

    // Spec: CAND-07-A10.3E (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3e)
    it("useCreateJobApplicant onError is called on failure", async () => {
      (jobApplicationService.submitApplication as any).mockRejectedValue(new Error("err"));
      const { result } = renderHook(() => useCreateJobApplicant(), { wrapper });
      result.current.mutate({} as any);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    // Spec: CAND-07-A10.3F (docs/spec/clauses/07-services-and-hooks.md#cand-07-a10-3f)
    it("useDeleteDraftJobApplicant callbacks work", async () => {
      (draftJobApplicantService.deleteDraftJobApplicant as any).mockResolvedValue({});
      const { result } = renderHook(() => useDeleteDraftJobApplicant(), { wrapper });
      result.current.mutate({} as any);
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(consoleLogSpy).toHaveBeenCalled();

      (draftJobApplicantService.deleteDraftJobApplicant as any).mockRejectedValue(new Error("err"));
      result.current.mutate({} as any);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });

  // OPS-1112: Home (the draft alert) and My Jobs read ["all-drafts", email]. Submit, save and discard must
  // not leave the old list in the cache for Home to draw first: `invalidateQueries` alone refetches only
  // lists that are on screen, so a list nobody shows is removed instead.
  describe("Drafts cache (OPS-1112)", () => {
    const EMAIL = "candidate@example.invalid";
    const KEY = ["all-drafts", EMAIL];
    const seedDrafts = () => {
      queryClient.setQueryData(KEY, { data: [{ name: "HR-APP-1" }] });
      queryClient.setQueryData(["job-opening", 1], { openings: [] });
    };

    beforeEach(() => {
      vi.spyOn(console, "log").mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    // Characterization: pins current behaviour, not endorsed.
    // Spec: CAND-04-A9.8A (docs/spec/clauses/04-dashboard.md#cand-04-a9-8a)
    it("a submitted application drops the cached drafts list that nobody is showing", async () => {
      (jobApplicationService.submitApplication as any).mockResolvedValue({ status: "ok" });
      seedDrafts();
      const { result } = renderHook(() => useCreateJobApplicant(), { wrapper });
      result.current.mutate({ opening: "job1", data: {} } as any);
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(queryClient.getQueryData(KEY)).toBeUndefined();
    });

    // Characterization: pins current behaviour, not endorsed.
    // Spec: CAND-04-A9.8B (docs/spec/clauses/04-dashboard.md#cand-04-a9-8b)
    it("a discarded draft drops the cached drafts list that nobody is showing", async () => {
      (draftJobApplicantService.deleteDraftJobApplicant as any).mockResolvedValue({});
      seedDrafts();
      const { result } = renderHook(() => useDeleteDraftJobApplicant(), { wrapper });
      result.current.mutate({} as any);
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(queryClient.getQueryData(KEY)).toBeUndefined();
    });

    it("useRefreshDrafts drops an unwatched drafts list and leaves other lists alone", async () => {
      seedDrafts();
      const { result } = renderHook(() => useRefreshDrafts(), { wrapper });
      await result.current();
      expect(queryClient.getQueryData(KEY)).toBeUndefined();
      expect(queryClient.getQueryData(["job-opening", 1])).toEqual({ openings: [] });
    });

    it("a drafts list that is on screen stays visible and is read again", async () => {
      (draftJobApplicantService.getAllDrafts as any)
        .mockResolvedValueOnce({ data: [{ name: "HR-APP-1" }] })
        .mockResolvedValueOnce({ data: [] });
      const { result } = renderHook(
        () => ({ drafts: useGetAllDrafts(EMAIL), refresh: useRefreshDrafts() }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.drafts.data).toEqual({ data: [{ name: "HR-APP-1" }] }));
      const done = result.current.refresh();
      expect(result.current.drafts.data).toEqual({ data: [{ name: "HR-APP-1" }] });
      await done;
      await waitFor(() => expect(result.current.drafts.data).toEqual({ data: [] }));
      expect(draftJobApplicantService.getAllDrafts).toHaveBeenCalledTimes(2);
    });

    it("a failed discard leaves the cached drafts list as it is", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      (draftJobApplicantService.deleteDraftJobApplicant as any).mockRejectedValue(new Error("err"));
      seedDrafts();
      const { result } = renderHook(() => useDeleteDraftJobApplicant(), { wrapper });
      result.current.mutate({} as any);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(queryClient.getQueryData(KEY)).toEqual({ data: [{ name: "HR-APP-1" }] });
    });
  });

  describe("useOpenJobFilters (PWHR-3057)", () => {
    it("keeps previous filter options on screen while choices for a new Country or State load", async () => {
      const initial = {
        location_enabled: true,
        skills_enabled: true,
        countries: ["Landia", "Otherland"],
        states: [],
        cities: [],
        skills: [{ skill: "Python", count: 2 }],
      };
      const forCountry = { ...initial, states: ["North", "South"] };
      const gate = Promise.withResolvers<typeof forCountry>();
      const resolveCountry = gate.resolve;
      vi.mocked(JobOpeningService.getOpenJobFilters)
        .mockResolvedValueOnce(initial)
        .mockImplementationOnce(() => gate.promise);

      const { result, rerender } = renderHook(
        ({ country, state }: { country?: string; state?: string }) => useOpenJobFilters({ country, state }),
        { initialProps: {}, wrapper },
      );
      await waitFor(() => expect(result.current.data).toEqual(initial));

      rerender({ country: "Landia" });
      expect(result.current.data).toEqual(initial);
      expect(JobOpeningService.getOpenJobFilters).toHaveBeenLastCalledWith("Landia", undefined);

      resolveCountry(forCountry);
      await waitFor(() => expect(result.current.data).toEqual(forCountry));
    });
  });

  // docs/spec/features/open-jobs-resume-match.md#rm-15
  describe("useInfiniteJobOpenings (RM-15)", () => {
    const pageOf = (page: number, names: string[], hasMore: boolean) => ({
      columns: [],
      search_filters: [],
      openings: names.map((name) => ({ name })),
      pagination: { total: 30, page, limit: 12, total_pages: hasMore ? page + 1 : page, has_more: hasMore },
    });

    it("asks for the first page with the search and filters, then the next page on request", async () => {
      (JobOpeningService.getJobOpening as any)
        .mockResolvedValueOnce(pageOf(1, ["A", "B"], true))
        .mockResolvedValueOnce(pageOf(2, ["C"], false));
      const filters = { country: "India" };

      const { result } = renderHook(
        () => useInfiniteJobOpenings({ limit: 12, searchTerm: "dev", email: "c@test.com", filters }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(JobOpeningService.getJobOpening).toHaveBeenCalledWith(1, 12, "dev", "c@test.com", filters);
      expect(result.current.hasNextPage).toBe(true);

      await act(async () => {
        await result.current.fetchNextPage();
      });
      expect(JobOpeningService.getJobOpening).toHaveBeenLastCalledWith(2, 12, "dev", "c@test.com", filters);
      await waitFor(() =>
        expect(result.current.data?.pages.flatMap((p) => p.openings.map((o) => o.name))).toEqual(["A", "B", "C"]),
      );
      expect(result.current.hasNextPage).toBe(false);
    });

    it("does not ask while disabled", () => {
      renderHook(() => useInfiniteJobOpenings({ limit: 12, enabled: false }), { wrapper });
      expect(JobOpeningService.getJobOpening).not.toHaveBeenCalled();
    });
  });
});
