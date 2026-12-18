import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup as cleanupRender, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import OpenJobsPage from "@/app/(portal)/open-jobs/page";
import { useAuth } from "@/lib/contexts/auth-context";
import { useInfiniteJobOpenings, useOpenJobFilters } from "@/lib/hooks/useJobOpening";
import { useGetSavedJobs, useToggleSavedJob } from "@/lib/hooks/useSavedJobs";
import { toast } from "sonner";
import React from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { OpenJobFilterOptions } from "@/types/job";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock auth context
vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: vi.fn(),
}));

// Mock hooks
vi.mock("@/lib/hooks/useJobOpening", () => ({
  useInfiniteJobOpenings: vi.fn(),
  useOpenJobFilters: vi.fn(() => ({ data: undefined })),
}));

vi.mock("@/lib/hooks/useSavedJobs", () => ({
  useGetSavedJobs: vi.fn(),
  useToggleSavedJob: vi.fn(),
}));

vi.mock("@/components/jobs/no-relevant-job-link", () => ({ NoRelevantJobLink: () => null }));
vi.mock("@/lib/careers/milestone", () => ({ SAVED_AND_DRAFTS_ENABLED: true }));

const mockTakePendingResume = vi.fn();
vi.mock("@/lib/careers/pending-resume", () => ({
  takePendingResume: (...args: unknown[]) => mockTakePendingResume(...args),
}));
const mockMatchConfig = vi.fn();
const mockMatchMutate = vi.fn();
vi.mock("@/lib/hooks/useResumeMatch", () => ({
  useResumeMatchConfig: () => ({ data: mockMatchConfig() }),
  useMatchResume: () => ({ mutate: mockMatchMutate, isPending: false }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// The plain list is an infinite query (RM-15): one server page per entry of `pages`.
type ListPage = { columns?: unknown[]; openings: Record<string, unknown>[]; pagination?: Record<string, unknown> };
const fetchNextPage = vi.fn();
function mockList(pages: ListPage | ListPage[], extra: Record<string, unknown> = {}) {
  const list = Array.isArray(pages) ? pages : [pages];
  vi.mocked(useInfiniteJobOpenings).mockReturnValue({
    data: { pages: list, pageParams: list.map((_, i) => i + 1) },
    isLoading: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage,
    ...extra,
  } as any);
}

// jsdom has no IntersectionObserver: this one lets a test bring the end of the list into view.
const observers: { callback: IntersectionObserverCallback; target?: Element }[] = [];
class FakeIntersectionObserver {
  entry: { callback: IntersectionObserverCallback; target?: Element };
  constructor(callback: IntersectionObserverCallback) {
    this.entry = { callback };
    observers.push(this.entry);
  }
  observe(target: Element) { this.entry.target = target; }
  disconnect() { const i = observers.indexOf(this.entry); if (i >= 0) observers.splice(i, 1); }
  unobserve() {}
  takeRecords() { return []; }
}
vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
const scrollToEnd = () =>
  act(() => {
    for (const o of [...observers]) {
      if (o.target) o.callback([{ isIntersecting: true, target: o.target } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
    }
  });

describe("OpenJobsPage - Saved Jobs", () => {
  const mockMutate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchConfig.mockReturnValue({ enabled: false });

    vi.mocked(useAuth).mockReturnValue({
      user: { email: "candidate@test.com" },
    } as any);

    mockList({
        columns: [
          { fieldname: "job_title", label: "Job Title", value_key: "job_title" },
          { fieldname: "company", label: "Company", value_key: "company" },
          { fieldname: "location", label: "Location", value_key: "location" },
          { fieldname: "status", label: "Status", value_key: "status" },
        ],
        openings: [
          {
            name: "HR-OPN-1",
            job_title: "Developer Job",
            company: "Test Corp",
            location: "Remote",
            employment_type: "Full-time",
            custom_work_experience: "3 years",
            lower_range: 10,
            upper_range: 15,
            description: "<p>Job Description HTML</p>",
            status: "Open",
            saved: true,
          },
        ],
      });

    vi.mocked(useGetSavedJobs).mockReturnValue({
      data: { saved_job_openings: ["HR-OPN-1"] },
      isLoading: false,
    } as any);

    vi.mocked(useToggleSavedJob).mockReturnValue({
      mutate: mockMutate,
    } as any);
  });

  it("renders open jobs list with correct bookmark status", async () => {
    render(<OpenJobsPage />);

    expect(screen.getByText("Developer Job")).toBeInTheDocument();
    
    // Check if the bookmark button is rendered as "Remove bookmark" because HR-OPN-1 is bookmarked
    expect(screen.getByRole("button", { name: "Remove bookmark" })).toBeInTheDocument();
  });

  it("calls toggle mutation on bookmark button click", async () => {
    render(<OpenJobsPage />);

    const bookmarkBtn = screen.getByRole("button", { name: "Remove bookmark" });
    fireEvent.click(bookmarkBtn);

    expect(mockMutate).toHaveBeenCalledWith(
      { email: "candidate@test.com", jobId: "HR-OPN-1" },
      expect.any(Object)
    );
  });
});

describe("OpenJobsPage - shared job link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchConfig.mockReturnValue({ enabled: false });
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    mockList({
        columns: [],
        openings: [
          { name: "HR-OPN-7", job_title: "Shared Role", company: "Test Corp", location: "Pune", description: "<p>JD</p>", status: "Open" },
        ],
      });
  });

  afterEach(() => window.history.pushState({}, "", "/"));

  it("searches for the shared job and opens its details", async () => {
    window.history.pushState({}, "", "/open-jobs?job=HR-OPN-7");
    render(<OpenJobsPage />);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Shared Role")).toBeInTheDocument();
    expect(vi.mocked(useInfiniteJobOpenings)).toHaveBeenCalledWith(expect.objectContaining({ searchTerm: "HR-OPN-7" }));
  });

  it("opens no dialog and runs no search without ?job=", () => {
    window.history.pushState({}, "", "/open-jobs");
    render(<OpenJobsPage />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(vi.mocked(useInfiniteJobOpenings)).not.toHaveBeenCalledWith(expect.objectContaining({ searchTerm: "HR-OPN-7" }));
  });
});


const ROW = (name: string, title: string, percentage: number, show = true) => ({
  name,
  job_title: title,
  designation: title,
  department: "Technology",
  location: "Pune",
  employment_type: "Full-time",
  company: "Test Corp",
  applied: false,
  match: { percentage, scored: true, show, matched_skills: ["Python"], missing_skills: ["Go"] },
});

describe("OpenJobsPage - resume match (PWHR-3056)", () => {
  const config = { enabled: true, accepted_extensions: ["pdf", "docx"], max_mb: 5, min_percent: 0 };
  const cv = () => new File(["%PDF-1.4 x"], "cv.pdf", { type: "application/pdf" });

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchConfig.mockReturnValue(config);
    mockTakePendingResume.mockResolvedValue(null);
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: [] }, isLoading: false } as any);
    mockList({
        columns: [],
        openings: [{ name: "HR-OPN-1", job_title: "Plain Order Job", company: "Test Corp", location: "Pune", status: "Open" }],
      });
  });

  afterEach(() => window.history.pushState({}, "", "/"));

  const succeedWith = (rows: ReturnType<typeof ROW>[], missing: string[] = []) =>
    mockMatchMutate.mockImplementation((_file: File, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ openings: rows, missing, total: rows.length }),
    );

  it("shows no resume drop and no percentages while resume matching is off", () => {
    mockMatchConfig.mockReturnValue({ enabled: false });
    render(<OpenJobsPage />);
    expect(screen.queryByTestId("match-resume-input")).not.toBeInTheDocument();
    expect(screen.getByText("Plain Order Job")).toBeInTheDocument();
  });

  it("lists the jobs in the server's match order with a percentage on each card after a resume is dropped", async () => {
    succeedWith([ROW("A", "Best Fit", 80), ROW("B", "Middle Fit", 40), ROW("C", "Other Fit", 40)]);
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });

    await screen.findByText("Best Fit");
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["Best Fit", "Middle Fit", "Other Fit"]);
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getAllByText("40%")).toHaveLength(2);
    expect(screen.queryByText("Plain Order Job")).not.toBeInTheDocument();
    expect(mockMatchMutate).toHaveBeenCalledWith(expect.any(File), expect.anything());
  });

  it("withholds a percentage the server marks as under the minimum but keeps the job's place", async () => {
    succeedWith([ROW("A", "Best Fit", 80), ROW("B", "Weak Fit", 5, false)]);
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });

    await screen.findByText("Weak Fit");
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.queryByText("5%")).not.toBeInTheDocument();
  });

  it("narrows the ranked list with the search box without changing the order", async () => {
    succeedWith([ROW("A", "Backend Engineer", 80), ROW("B", "Sales Lead", 70), ROW("C", "Data Engineer", 60)]);
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });
    await screen.findByText("Backend Engineer");

    fireEvent.change(screen.getByPlaceholderText(/Search by job title/), { target: { value: "engineer" } });
    await waitFor(() => expect(screen.queryByText("Sales Lead")).not.toBeInTheDocument());
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Backend Engineer", "Data Engineer"]);
  });

  it("clearing the resume restores the default list and hides the percentages", async () => {
    succeedWith([ROW("A", "Best Fit", 80)]);
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });
    await screen.findByText("80%");

    fireEvent.click(screen.getByRole("button", { name: /Clear resume/ }));
    expect(await screen.findByText("Plain Order Job")).toBeInTheDocument();
    expect(screen.queryByText("80%")).not.toBeInTheDocument();
    expect(screen.queryByText("Best Fit")).not.toBeInTheDocument();
  });

  it("tells the candidate which fields could not be read from the resume", async () => {
    succeedWith([ROW("A", "Best Fit", 20)], ["skills", "experience"]);
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });
    expect(await screen.findByText(/could not read your skills, experience/)).toBeInTheDocument();
  });

  it("shows the server's message and keeps the default list when the resume cannot be read", async () => {
    mockMatchMutate.mockImplementation((_file: File, opts: { onError: (e: Error) => void }) =>
      opts.onError(new Error("No readable text was found in the resume.")),
    );
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("No readable text was found in the resume.");
    expect(screen.getByText("Plain Order Job")).toBeInTheDocument();
  });

  it("refuses a file type the server does not accept without calling the server", () => {
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [new File(["x"], "cv.exe")] } });
    expect(screen.getByRole("alert")).toHaveTextContent("Upload a PDF, DOCX file.");
    expect(mockMatchMutate).not.toHaveBeenCalled();
  });
});

describe("OpenJobsPage - match rows (RM-10..RM-14)", () => {
  const config = { enabled: true, accepted_extensions: ["pdf", "docx"], max_mb: 5, min_percent: 0 };
  const cv = () => new File(["%PDF-1.4 x"], "cv.pdf", { type: "application/pdf" });
  const scored = (name: string, title: string, percentage: number, matched: string[], skills: string[], show = true) => ({
    ...ROW(name, title, percentage, show),
    skills,
    match: { percentage, scored: percentage > 0, show, matched_skills: matched, missing_skills: [] },
  });
  const rowOf = (title: string) => screen.getByRole("article", { name: title });

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchConfig.mockReturnValue(config);
    mockTakePendingResume.mockResolvedValue(null);
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: [] }, isLoading: false } as any);
    mockList({
        columns: [],
        openings: [{ name: "HR-OPN-1", job_title: "Plain Order Job", company: "Test Corp", location: "Pune", status: "Open" }],
      });
  });

  const dropWith = async (rows: unknown[], firstTitle: string) => {
    mockMatchMutate.mockImplementation((_file: File, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ openings: rows, missing: [], total: rows.length }),
    );
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), { target: { files: [cv()] } });
    await screen.findByText(firstTitle);
  };

  it("lays out the plain list and the ranked list as one row per line", async () => {
    render(<OpenJobsPage />);
    expect(screen.getByTestId("job-list")).toHaveAttribute("data-layout", "rows");
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Plain Order Job"]);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText("match with resume")).not.toBeInTheDocument();
    cleanupRender();

    await dropWith([scored("A", "Best Fit", 80, [], []), scored("B", "Next Fit", 40, [], [])], "Best Fit");
    expect(screen.getByTestId("job-list")).toHaveAttribute("data-layout", "rows");
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual(["Best Fit", "Next Fit"]);
  });

  it("shows a match bar at the percentage, coloured by tier", async () => {
    await dropWith(
      [scored("A", "High Fit", 80, [], []), scored("B", "Mid Fit", 30, [], []), scored("C", "Low Fit", 10, [], [])],
      "High Fit",
    );
    const bar = (title: string) => within(rowOf(title)).getByRole("progressbar", { name: "Match with resume" });
    expect(bar("High Fit")).toHaveAttribute("aria-valuenow", "80");
    expect(bar("High Fit")).toHaveAttribute("data-tier", "high");
    expect(bar("Mid Fit")).toHaveAttribute("data-tier", "medium");
    expect(bar("Low Fit")).toHaveAttribute("data-tier", "low");
    expect(within(rowOf("High Fit")).getByText("match with resume")).toBeInTheDocument();
  });

  it("shows no match block for a row under the minimum", async () => {
    await dropWith([scored("A", "Best Fit", 80, [], []), scored("B", "Weak Fit", 5, [], [], false)], "Best Fit");
    expect(within(rowOf("Weak Fit")).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(rowOf("Weak Fit")).queryByText("5%")).not.toBeInTheDocument();
  });

  it("marks only the first-ranked job as the best match", async () => {
    await dropWith([scored("A", "Best Fit", 80, [], []), scored("B", "Next Fit", 80, [], [])], "Best Fit");
    expect(screen.getAllByText("Best match")).toHaveLength(1);
    expect(within(rowOf("Best Fit")).getByText("Best match")).toBeInTheDocument();
    expect(rowOf("Best Fit")).toHaveAttribute("data-best-match", "true");
    expect(rowOf("Next Fit")).not.toHaveAttribute("data-best-match");
  });

  it("marks no job when nothing scored", async () => {
    await dropWith([scored("A", "No Fit", 0, [], []), scored("B", "Also None", 0, [], [])], "No Fit");
    expect(screen.queryByText("Best match")).not.toBeInTheDocument();
  });

  it("a search that hides the best match marks no other row", async () => {
    await dropWith([scored("A", "Backend Engineer", 80, [], []), scored("B", "Sales Lead", 70, [], [])], "Backend Engineer");
    fireEvent.change(screen.getByPlaceholderText(/Search by job title/), { target: { value: "sales" } });
    await waitFor(() => expect(screen.queryByText("Backend Engineer")).not.toBeInTheDocument());
    expect(screen.queryByText("Best match")).not.toBeInTheDocument();
  });

  it("highlights the skills the server matched, ignoring case", async () => {
    await dropWith([scored("A", "Best Fit", 60, ["Python"], ["python", "Go"])], "Best Fit");
    const row = rowOf("Best Fit");
    expect(within(row).getByText("python").closest("[data-matched]")).toHaveAttribute("data-matched", "true");
    expect(within(row).getByText("Go").closest("[data-matched]")).toHaveAttribute("data-matched", "false");
    expect(within(row).getAllByText("(matched)")).toHaveLength(1);
  });

  it("counts the ranked jobs after a search", async () => {
    await dropWith(
      [scored("A", "Backend Engineer", 80, [], []), scored("B", "Sales Lead", 70, [], []), scored("C", "Data Engineer", 60, [], [])],
      "Backend Engineer",
    );
    expect(screen.getByText("3 jobs")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search by job title/), { target: { value: "sales" } });
    expect(await screen.findByText("1 job")).toBeInTheDocument();
  });

  it("names the matched file in the resume panel", async () => {
    await dropWith([scored("A", "Best Fit", 80, [], [])], "Best Fit");
    const panel = screen.getByRole("region", { name: "Resume match" });
    expect(within(panel).getByText("cv.pdf")).toBeInTheDocument();
    expect(within(panel).getByText("Jobs are ranked by how well your resume matches.")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: /Clear resume/ })).toBeInTheDocument();
  });

  // RM-17
  it("shows the plain row's chips, salary and applied mark", () => {
    mockList({
      columns: [],
      openings: [
        {
          name: "HR-OPN-9", job_title: "Payroll Executive", company: "PhysicsWallah Limited", location: "B2G School – Kalburgi – KA",
          department: "Tuition Center Floor Operations", employment_type: "Member", custom_salary: "5 - 7 LPA",
          skills: ["Payroll"], applied: true, status: "Open",
        },
      ],
    });
    render(<OpenJobsPage />);
    const row = rowOf("Payroll Executive");
    for (const text of ["PhysicsWallah Limited", "B2G School – Kalburgi – KA", "Tuition Center Floor Operations", "Member", "Payroll", "Applied"]) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(within(row).getByText(/5 - 7 LPA/)).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Bookmark job" })).toBeInTheDocument();
  });

  // RM-9
  it("offers no bookmark on a ranked row", async () => {
    await dropWith([scored("A", "Best Fit", 80, [], [])], "Best Fit");
    expect(within(rowOf("Best Fit")).queryByRole("button", { name: /bookmark/i })).not.toBeInTheDocument();
  });
});

describe("OpenJobsPage - loading on scroll (RM-15..RM-18)", () => {
  const job = (n: number) => ({ name: `HR-OPN-${n}`, job_title: `Job ${n}`, company: "Acme", location: "Pune", status: "Open" });
  const page = (from: number, to: number, pageNo: number, hasMore: boolean, total = 30) => ({
    columns: [],
    openings: Array.from({ length: to - from + 1 }, (_, i) => job(from + i)),
    pagination: { total, page: pageNo, limit: 12, total_pages: Math.ceil(total / 12), has_more: hasMore },
  });
  const titles = () => screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"));

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchConfig.mockReturnValue({ enabled: false });
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useOpenJobFilters).mockReturnValue({ data: undefined } as any);
  });

  it("has no pager", () => {
    mockList(page(1, 12, 1, true), { hasNextPage: true });
    render(<OpenJobsPage />);
    expect(screen.queryByRole("button", { name: /Next/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Previous/ })).not.toBeInTheDocument();
  });

  it("asks for the next page when the end of the list comes into view", () => {
    mockList(page(1, 12, 1, true), { hasNextPage: true });
    render(<OpenJobsPage />);
    expect(fetchNextPage).not.toHaveBeenCalled();
    scrollToEnd();
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("adds the next page below the first and shows a loading line while it comes", () => {
    mockList([page(1, 12, 1, true), page(13, 24, 2, true)], { hasNextPage: true, isFetchingNextPage: true });
    render(<OpenJobsPage />);
    expect(titles()).toHaveLength(24);
    expect(titles()[12]).toBe("Job 13");
    expect(screen.getByText("Loading more jobs…")).toBeInTheDocument();
  });

  it("does not ask again while a page is on its way", () => {
    mockList(page(1, 12, 1, true), { hasNextPage: true, isFetchingNextPage: true });
    render(<OpenJobsPage />);
    scrollToEnd();
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it("stops when the server has no more pages", () => {
    mockList([page(1, 12, 1, true), page(13, 14, 2, false, 14)], { hasNextPage: false });
    render(<OpenJobsPage />);
    scrollToEnd();
    expect(fetchNextPage).not.toHaveBeenCalled();
    expect(titles()).toHaveLength(14);
  });

  it("shows a job that comes back on two pages once", () => {
    mockList([page(1, 12, 1, true), page(12, 20, 2, false, 20)]);
    render(<OpenJobsPage />);
    expect(titles().filter((t) => t === "Job 12")).toHaveLength(1);
    expect(titles()).toHaveLength(20);
  });

  // RM-18
  it("counts the jobs of the plain list", () => {
    mockList(page(1, 12, 1, true), { hasNextPage: true });
    render(<OpenJobsPage />);
    expect(screen.getByText("30 jobs")).toBeInTheDocument();
  });

  // UL-2, UL-3: the drop zone shows the limit that really applies (4 MB through the portal).
  it("shows the real upload limit on the resume drop zone", () => {
    mockMatchConfig.mockReturnValue({ enabled: true, accepted_extensions: ["pdf"], max_mb: 5, min_percent: 0 });
    mockList(page(1, 12, 1, false));
    render(<OpenJobsPage />);
    expect(screen.getByText(/PDF, up to 4 MB\. Your resume is not saved unless you apply\./)).toBeInTheDocument();
  });

  // RM-16
  it("shows the next rows of the ranked list without calling the server", async () => {
    mockMatchConfig.mockReturnValue({ enabled: true, accepted_extensions: ["pdf"], max_mb: 5, min_percent: 0 });
    mockList(page(1, 12, 1, true), { hasNextPage: true });
    const ranked = Array.from({ length: 14 }, (_, i) => ROW(`R${i + 1}`, `Ranked ${i + 1}`, 90 - i));
    mockMatchMutate.mockImplementation((_file: File, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ openings: ranked, missing: [], total: ranked.length }),
    );
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), {
      target: { files: [new File(["%PDF-1.4 x"], "cv.pdf", { type: "application/pdf" })] },
    });
    await screen.findByText("Ranked 1");
    expect(titles()).toHaveLength(12);
    scrollToEnd();
    expect(titles()).toHaveLength(14);
    expect(titles().at(-1)).toBe("Ranked 14");
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  // RM-17
  it("offers a Show more jobs button without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    try {
      mockList(page(1, 12, 1, true), { hasNextPage: true });
      render(<OpenJobsPage />);
      fireEvent.click(screen.getByRole("button", { name: "Show more jobs" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    } finally {
      vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
    }
  });
});

describe("OpenJobsPage - resume parked on the public page (OPS-1018)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTakePendingResume.mockResolvedValue(new File(["cv"], "cv.pdf", { type: "application/pdf" }));
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useGetSavedJobs).mockReturnValue({ data: { saved_job_openings: [] }, isLoading: false } as any);
    mockList({ columns: [], openings: [] });
  });

  afterEach(() => window.history.pushState({}, "", "/"));

  // Spec: CAND-01-A1.5D (docs/spec/clauses/01-overview-routing-and-session.md#cand-01-a1-5d)
  it("takes a resume parked for ?tab=smart-match out of storage and does not match it while resume matching is off", async () => {
    mockMatchConfig.mockReturnValue({ enabled: false });
    window.history.pushState({}, "", "/open-jobs?tab=smart-match");
    render(<OpenJobsPage />);

    await waitFor(() => expect(mockTakePendingResume).toHaveBeenCalledTimes(1));
    expect(mockMatchMutate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("match-resume-input")).not.toBeInTheDocument();
  });

  it("does not touch the parked resume on a plain visit", async () => {
    mockMatchConfig.mockReturnValue({ enabled: true, accepted_extensions: ["pdf"], max_mb: 5 });
    window.history.pushState({}, "", "/open-jobs");
    render(<OpenJobsPage />);

    expect(await screen.findByTestId("match-resume-input")).toBeInTheDocument();
    expect(mockTakePendingResume).not.toHaveBeenCalled();
  });

  it("matches the parked resume once when resume matching is on", async () => {
    mockMatchConfig.mockReturnValue({ enabled: true, accepted_extensions: ["pdf"], max_mb: 5 });
    window.history.pushState({}, "", "/open-jobs?tab=smart-match");
    render(<OpenJobsPage />);

    await waitFor(() => expect(mockMatchMutate).toHaveBeenCalledTimes(1));
    expect((mockMatchMutate.mock.calls[0][0] as File).name).toBe("cv.pdf");
    expect(mockTakePendingResume).toHaveBeenCalledTimes(1);
  });
});


describe("OpenJobsPage - search (PWHR-3058)", () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({
    name: `HR-OPN-${i + 1}`, job_title: `Backend Developer ${i + 1}`, company: "Acme", location: "Pune",
    skills: i === 0 ? ["Python", "Django"] : [], status: "Open",
  }));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    window.history.pushState({}, "", "/open-jobs");
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    mockList({ columns: [], openings: rows, pagination: { total: 6, page: 1, total_pages: 1, has_more: false } });
  });
  afterEach(() => vi.useRealTimers());

  const lastArgs = () => vi.mocked(useInfiniteJobOpenings).mock.calls.at(-1)![0];
  const type = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search jobs" }), { target: { value } });

  // The list is keyed on the search, so a new search is a new list read from its first page (RM-15).
  it("sends the text to the server once typing pauses, from the first page", () => {
    render(<OpenJobsPage />);
    type("django");
    expect(lastArgs()).toMatchObject({ searchTerm: undefined });
    act(() => void vi.advanceTimersByTime(400));
    expect(lastArgs()).toMatchObject({ searchTerm: "django" });
    expect(lastArgs()).not.toHaveProperty("page");
  });

  it("drops the search term when the box is cleared", () => {
    render(<OpenJobsPage />);
    type("django");
    act(() => void vi.advanceTimersByTime(400));
    type("");
    act(() => void vi.advanceTimersByTime(400));
    expect(lastArgs()).toMatchObject({ searchTerm: undefined });
  });

  it("shows the skills of each job and a no-result state naming the search", () => {
    const { rerender } = render(<OpenJobsPage />);
    expect(screen.getByText("Django")).toBeInTheDocument();

    mockList({ columns: [], openings: [], pagination: { total_pages: 1 } });
    type("kubernetes");
    act(() => void vi.advanceTimersByTime(400));
    rerender(<OpenJobsPage />);
    expect(screen.getByRole("heading", { name: "No jobs found for “kubernetes”" })).toBeInTheDocument();
  });
});

describe("OpenJobsPage - location and skills filters (PWHR-3057)", () => {
  const options = {
    location_enabled: true,
    skills_enabled: true,
    countries: ["India", "Oman"],
    states: ["Maharashtra"],
    cities: ["Pune"],
    skills: [{ skill: "Python", count: 2 }, { skill: "SQL", count: 1 }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ user: { email: "candidate@test.com" } } as any);
    vi.mocked(useGetSavedJobs).mockReturnValue({ data: [] } as any);
    vi.mocked(useToggleSavedJob).mockReturnValue({ mutate: vi.fn() } as any);
    vi.mocked(useOpenJobFilters).mockReturnValue({ data: options } as any);
    mockList({
      columns: [],
      openings: [{ name: "HR-OPN-1", job_title: "Developer Job", company: "Test Corp", location: "Pune" }],
      pagination: { total: 1, page: 1, limit: 12, total_pages: 1, has_more: false },
    });
  });

  // OJF-4 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("passes the chosen location to the list and asks for the states of that country", () => {
    render(<OpenJobsPage />);
    expect(vi.mocked(useInfiniteJobOpenings)).toHaveBeenLastCalledWith(expect.objectContaining({ filters: {} }));
    fireEvent.change(screen.getByLabelText("Country"), { target: { value: "India" } });
    expect(vi.mocked(useInfiniteJobOpenings)).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: { country: "India", state: undefined, city: undefined } }),
    );
    expect(vi.mocked(useOpenJobFilters)).toHaveBeenLastCalledWith(expect.objectContaining({ country: "India" }));
  });

  // OJF-9 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("starts the list again and keeps the search text when a filter changes", async () => {
    render(<OpenJobsPage />);
    fireEvent.change(screen.getByPlaceholderText(/Search by job title/), { target: { value: "dev" } });
    await waitFor(() =>
      expect(vi.mocked(useInfiniteJobOpenings)).toHaveBeenLastCalledWith(expect.objectContaining({ searchTerm: "dev" })),
    );
    fireEvent.click(screen.getByRole("button", { name: /Role \/ Skills/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Python" }));
    expect(vi.mocked(useInfiniteJobOpenings)).toHaveBeenLastCalledWith(
      expect.objectContaining({ searchTerm: "dev", filters: { skills: ["Python"] } }),
    );
  });

  it("keeps the filter bar mounted and cascading Country -> State -> City after a resume drop (PWHR-3057)", async () => {
    mockMatchConfig.mockReturnValue({ enabled: true, accepted_extensions: ["pdf", "docx"], max_mb: 5, min_percent: 0 });
    const rankedRows = [
      { ...ROW("A", "Top Pune Role", 90), country: "India", state: "Maharashtra", city: "Pune", skills: ["Python"] },
      { ...ROW("B", "Mid Mumbai Role", 70), country: "India", state: "Maharashtra", city: "Mumbai", skills: ["Python"] },
      { ...ROW("C", "Low Muscat Role", 50), country: "Oman", state: "Muscat", city: "Muscat", skills: ["SQL"] },
    ];
    mockMatchMutate.mockImplementation((_file: File, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ openings: rankedRows, missing: [], total: rankedRows.length }),
    );
    vi.mocked(useOpenJobFilters).mockImplementation(({ country, state }) => ({
      data: {
        location_enabled: true,
        skills_enabled: true,
        countries: ["India", "Oman"],
        states: country === "India" ? ["Maharashtra"] : country === "Oman" ? ["Muscat"] : [],
        cities: country === "India" && state === "Maharashtra" ? ["Pune", "Mumbai"] : [],
        skills: [{ skill: "Python", count: 2 }, { skill: "SQL", count: 1 }],
      },
    }) as unknown as UseQueryResult<OpenJobFilterOptions>); // test double: the page reads only `data`

    render(<OpenJobsPage />);
    fireEvent.change(screen.getByTestId("match-resume-input"), {
      target: { files: [new File(["%PDF-1.4 x"], "cv.pdf", { type: "application/pdf" })] },
    });
    await screen.findByText("Top Pune Role");

    fireEvent.change(screen.getByLabelText("Country"), { target: { value: "India" } });
    expect(screen.getByTestId("open-jobs-filters")).toBeInTheDocument();
    expect(vi.mocked(useOpenJobFilters)).toHaveBeenLastCalledWith({ country: "India", state: undefined });
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Top Pune Role",
      "Mid Mumbai Role",
    ]);

    fireEvent.change(screen.getByLabelText("State"), { target: { value: "Maharashtra" } });
    expect(screen.getByTestId("open-jobs-filters")).toBeInTheDocument();
    expect(vi.mocked(useOpenJobFilters)).toHaveBeenLastCalledWith({ country: "India", state: "Maharashtra" });

    fireEvent.change(screen.getByLabelText("City"), { target: { value: "Pune" } });
    expect(screen.getByTestId("open-jobs-filters")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Top Pune Role"]);
    expect(screen.getByText("90%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Top Pune Role",
      "Mid Mumbai Role",
      "Low Muscat Role",
    ]);
  });
});
