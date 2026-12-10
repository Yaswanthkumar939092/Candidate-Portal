"use client";

import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { ResumeMatchPanel } from "@/components/jobs/resume-match-panel";
import { useMatchResume, useResumeMatchConfig } from "@/lib/hooks/useResumeMatch";
import {
  filterMatchRows,
  bestMatchId,
  matchRowToJob,
  type MatchedJob,
  type ResumeMatchResult,
} from "@/lib/careers/resume-match";
import { JobMatchCard } from "@/components/jobs/job-match-card";
import { JobMatchRow } from "@/components/jobs/job-match-row";
import { JobDetailDialog } from "@/components/jobs/job-detail-dialog";
import { cn, formatDateDDMMYYYY } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useJobOpening, useOpenJobFilters } from "@/lib/hooks/useJobOpening";
import { OpenJobsFilters } from "@/components/jobs/open-jobs-filters";
import type { OpenJobFilters } from "@/types/job";
import { useToggleSavedJob } from "@/lib/hooks/useSavedJobs";
import { SAVED_AND_DRAFTS_ENABLED } from "@/lib/careers/milestone";
import { useAuth } from "@/lib/contexts/auth-context";
import { CustomJobOpening } from "@/types/job";
import { takePendingResume } from "@/lib/careers/pending-resume";
import { SHARED_JOB_PARAM } from "@/lib/careers/login-redirect";
import { toast } from "sonner";
import { NoRelevantJobLink } from "@/components/jobs/no-relevant-job-link";


const JOBS_PER_PAGE = 6;

// ---------------------------------------------------------------------------
// Pagination Component
// ---------------------------------------------------------------------------
function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const MAX_VISIBLE = 5;

  const getVisiblePages = (): (number | "ellipsis-start" | "ellipsis-end")[] => {
    if (totalPages <= MAX_VISIBLE) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    let start = Math.max(1, currentPage - Math.floor(MAX_VISIBLE / 2));
    let end = start + MAX_VISIBLE - 1;

    if (end > totalPages) {
      end = totalPages;
      start = end - MAX_VISIBLE + 1;
    }

    const pages: (number | "ellipsis-start" | "ellipsis-end")[] = [];

    if (start > 1) pages.push("ellipsis-start");
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < totalPages) pages.push("ellipsis-end");

    return pages;
  };

  const visiblePages = getVisiblePages();

  return (
    <div className="flex items-center justify-center gap-1 flex-wrap">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="flex items-center gap-1 hover:cursor-pointer rounded-full border border-border px-4 py-2 text-sm text-muted-foreground disabled:opacity-40 hover:bg-muted transition-colors"
      >
        ‹ Previous
      </button>

      {visiblePages.map((page, idx) =>
        typeof page === "string" ? (
          <span
            key={page}
            className="h-9 w-9 flex items-center justify-center text-sm text-muted-foreground"
          >
            …
          </span>
        ) : (
          <button
            key={page}
            onClick={() => onPageChange(page)}
            className={cn(
              "h-9 w-9 rounded-full text-sm font-medium transition-colors",
              page === currentPage
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted cursor-pointer",
            )}
          >
            {page}
          </button>
        ),
      )}

      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="flex items-center gap-1 hover:cursor-pointer rounded-full border border-border px-4 py-2 text-sm text-muted-foreground disabled:opacity-40 hover:bg-muted transition-colors"
      >
        Next ›
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
export default function OpenJobsPage() {
  const [currentPage, setCurrentPage] = useState(1);
  // `/open-jobs?job=<id>` is a shared job link: search for that job and open its details.
  const [sharedJobId, setSharedJobId] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { user } = useAuth();
  const userEmail = user?.email || user?.user_metadata?.email || "";
  const [ranked, setRanked] = useState<ResumeMatchResult | null>(null);
  // Location (Country -> State -> City) and Role / Skills filters; they combine with the search box.
  const [jobFilters, setJobFilters] = useState<OpenJobFilters>({});
  // Stays on after a resume drop: the ranked list is filtered with the same choices, and
  // turning it off left the bar with no options as soon as a new Country or State was picked.
  const { data: filterOptions } = useOpenJobFilters({
    country: jobFilters.country,
    state: jobFilters.state,
  });

  const { data: jobOpeningsResponse, isLoading: isListLoading } = useJobOpening({
    page: currentPage,
    limit: JOBS_PER_PAGE,
    searchTerm: debouncedSearch || undefined,
    email: userEmail || undefined,
    enabled: !ranked,
    filters: jobFilters,
  });
  const isLoading = !ranked && isListLoading;
  const jobOpenings = useMemo(() => jobOpeningsResponse?.openings || [], [jobOpeningsResponse]);
  const jobColumns = useMemo(() => jobOpeningsResponse?.columns || [], [jobOpeningsResponse]);

  // Resume drop: the server parses the resume and returns every open job ranked by match %
  // (PWHR-3056). Shown only when Recruitment Settings > Resume Job Match is on.
  const { data: matchConfig } = useResumeMatchConfig();
  const { mutate: runMatchRequest, isPending: matching } = useMatchResume();
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);

  const runMatch = useCallback(
    (file: File) => {
      setResumeFile(file);
      setMatchError(null);
      runMatchRequest(file, {
        onSuccess: (result) => {
          setRanked(result);
          setCurrentPage(1);
        },
        onError: (error) => {
          setResumeFile(null);
          setMatchError(error.message);
        },
      });
    },
    [runMatchRequest],
  );

  const clearMatch = useCallback(() => {
    setRanked(null);
    setResumeFile(null);
    setMatchError(null);
    setCurrentPage(1);
  }, []);

  // Arriving from the public careers page after login (?tab=smart-match): match the resume the
  // visitor dropped before logging in. The parked file is always taken out of the browser's
  // storage; it is matched only when resume matching is on (OPS-1018).
  const [carriedResume, setCarriedResume] = useState<File | null>(null);
  const carriedStarted = useRef(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") !== "smart-match") return;
    void takePendingResume().then(setCarriedResume);
  }, []);
  useEffect(() => {
    if (!carriedResume || !matchConfig?.enabled || carriedStarted.current) return;
    carriedStarted.current = true;
    runMatch(carriedResume);
  }, [carriedResume, matchConfig, runMatch]);
  const toggleSavedJobMutation = useToggleSavedJob();
  const [pendingBookmarkId, setPendingBookmarkId] = useState<string | null>(null);


  // filters state
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).get(SHARED_JOB_PARAM);
    if (!shared) return;
    setSharedJobId(shared);
    setSearchText(shared);
    setDebouncedSearch(shared);
  }, []);

  // Detail dialog
  const [selectedJob, setSelectedJob] = useState<MatchedJob | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);



  const handleViewDetails = (job: MatchedJob) => {
    setSelectedJob(job);
    setDialogOpen(true);
  };

  const handleBookmark = (jobId: string) => {
    if (!userEmail) {
      toast.error("Please log in to save jobs");
      return;
    }
    setPendingBookmarkId(jobId);
    toggleSavedJobMutation.mutate(
      { email: userEmail, jobId },
      {
        onSettled: () => setPendingBookmarkId(null),
        onSuccess: (data) => {
          if (data?.action === "saved") {
            toast.success("Job saved successfully");
          } else {
            toast.success("Job removed from saved list");
          }
        },
        onError: () => {
          toast.error("Failed to update saved job status");
        },
      },
    );
  };

  // Filter change handlers — also reset page to 1
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchText(value);
    // Debounce the search to avoid hammering the API on every keystroke
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setCurrentPage(1);
    }, 400);
  };

  const handleFiltersChange = (next: OpenJobFilters) => {
    setJobFilters(next);
    setCurrentPage(1);
  };

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);



  const mappedJobs: MatchedJob[] = useMemo(() => {
    const list = Array.isArray(jobOpenings) ? jobOpenings : [];

    return list.map((job: CustomJobOpening) => ({
      id: job.name,
      title: job.job_title || job.designation,
      company: job.company,
      location: job.location || "Not specified",
      type: job.employment_type || "full-time",
      experience: job.custom_work_experience || "",
      lower_range: job.lower_range ?? null,
      upper_range: job.upper_range ?? null,
      description: job.description,
      status: job.status,
      custom_qualifications: [],
      salary:
        job.custom_salary ||
        (job.lower_range && job.upper_range
          ? `${job.lower_range} - ${job.upper_range}`
          : "Not disclosed"),
      skills: Array.isArray(job.skills) ? job.skills : job.skills_required ? job.skills_required.split(" ") : [],
      matchPercentage: 0,
      applied: job.applied,
      saved: job.saved,
    }));
  }, [jobOpenings]);

  // Open the shared job as soon as the search brings it back (once).
  const sharedJobOpened = useRef(false);
  useEffect(() => {
    if (!sharedJobId || sharedJobOpened.current) return;
    const shared = mappedJobs.find((j) => j.id === sharedJobId);
    if (!shared) return;
    sharedJobOpened.current = true;
    setSelectedJob(shared);
    setDialogOpen(true);
  }, [sharedJobId, mappedJobs]);

  // Build column metadata for each opening, extracting values via value_key.
  // Exclude 'name' (used as ID) and 'job_title' (already shown as card title).
  const openingColumnData = useMemo(() => {
    const displayColumns = jobColumns.filter(
      (col) => col.value_key !== "name" && col.value_key !== "job_title",
    );
    const map = new Map<string, Array<{ label: string; value: string }>>();
    const list = Array.isArray(jobOpenings) ? jobOpenings : [];
    list.forEach((opening: any) => {
      const fields = displayColumns
        .map((col) => {
          let val = String(opening[col.value_key] ?? "");
          if ((col.value_key === "posted_on" || col.value_key.toLowerCase().includes("date")) && val) {
            val = formatDateDDMMYYYY(val, "-");
          }
          return {
            label: col.label,
            value: val,
          };
        })
        .filter((f) => f.value !== "" && f.value !== "null");
      map.set(opening.name, fields);
    });
    return map;
  }, [jobColumns, jobOpenings]);

  // With a resume matched, the list is the server's ranking (best match first, ties in the usual
  // order). The search box narrows it without changing that order, and pages are cut here; without
  // one, the list is the server-paged, server-searched list.
  const rankedRows = useMemo(
    () => (ranked ? filterMatchRows(ranked.openings, debouncedSearch, jobFilters) : []),
    [ranked, debouncedSearch, jobFilters],
  );
  const totalPages = ranked
    ? Math.max(Math.ceil(rankedRows.length / JOBS_PER_PAGE), 1)
    : (jobOpeningsResponse?.pagination?.total_pages ?? 1);

  const handlePageChange = (page: number) => {
    if (page < 1) return;
    if (ranked ? page > totalPages : mappedJobs.length < JOBS_PER_PAGE && page > currentPage) return;

    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filteredJobs: MatchedJob[] = useMemo(() => {
    if (!ranked) return mappedJobs;
    const start = (currentPage - 1) * JOBS_PER_PAGE;
    return rankedRows.slice(start, start + JOBS_PER_PAGE).map(matchRowToJob);
  }, [ranked, mappedJobs, rankedRows, currentPage]);

  // RM-12: the server's first-ranked job, from the whole ranking, so a search never passes the mark on.
  const bestMatch = useMemo(() => (ranked ? bestMatchId(ranked.openings) : null), [ranked]);

  const matchColumnFields = (job: MatchedJob) => {
    const row = ranked?.openings.find((r) => r.name === job.id);
    if (!row) return undefined;
    return [
      { label: "Company", value: row.company ?? "" },
      { label: "Location", value: row.location ?? "" },
      { label: "Department", value: row.department ?? "" },
      { label: "Employment Type", value: row.employment_type ?? "" },
    ].filter((f) => f.value);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Open Jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Find opportunities that match your skills within the organization.
        </p>
        <div className="mt-2">
          <NoRelevantJobLink />
        </div>
      </div>

      {matchConfig?.enabled && (
        <ResumeMatchPanel
          config={matchConfig}
          file={resumeFile}
          matching={matching}
          matched={!!ranked}
          error={matchError}
          missing={ranked?.missing ?? []}
          onFile={runMatch}
          onClear={clearMatch}
        />
      )}

      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative md:max-w-xl flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <Input
              type="search"
              aria-label="Search jobs"
              placeholder="Search by job title, skills, location, department..."
              className="pl-9"
              value={searchText}
              onChange={handleSearchChange}
            />
          </div>
          {ranked && (
            <span className="self-start text-sm text-muted-foreground sm:self-center" aria-live="polite">
              {rankedRows.length} {rankedRows.length === 1 ? "job" : "jobs"}
            </span>
          )}
        </div>

        <OpenJobsFilters options={filterOptions} value={jobFilters} onChange={handleFiltersChange} />

        {/* JOB LIST */}
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: JOBS_PER_PAGE }).map((_, i) => (
              <div key={i} className="rounded-lg border p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <Skeleton className="h-5 w-3/5" />
                  <Skeleton className="h-5 w-10 shrink-0 rounded-full" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-6 w-24 rounded-md" />
                  <Skeleton className="h-6 w-28 rounded-md" />
                  <Skeleton className="h-6 w-20 rounded-md" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Skeleton className="h-5 w-14 rounded-full" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <Skeleton className="h-9 w-28 rounded-md" />
                  <Skeleton className="h-8 w-8 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <EmptyState
            title={debouncedSearch ? `No jobs found for “${debouncedSearch.trim()}”` : "No Open Jobs Found"}
            description={debouncedSearch ? "Try different words, or clear the search to see every open job." : "No open jobs found. Try adjusting your filters."}
          />
        ) : (
          <>
            {ranked ? (
              <div data-testid="job-list" data-layout="rows" className="flex flex-col gap-3">
                {filteredJobs.map((job) => (
                  <JobMatchRow
                    key={job.id}
                    job={job}
                    columnFields={matchColumnFields(job)}
                    bestMatch={job.id === bestMatch}
                    onViewDetails={() => handleViewDetails(job)}
                  />
                ))}
              </div>
            ) : (
            <div data-testid="job-list" data-layout="grid" className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredJobs.map((job) => (
                <JobMatchCard
                  key={job.id}
                  job={job}
                  columnFields={ranked ? matchColumnFields(job) : openingColumnData.get(job.id)}
                  isBookmarked={job.saved ?? false}
                  isBookmarkPending={pendingBookmarkId === job.id}
                  onBookmark={SAVED_AND_DRAFTS_ENABLED && !ranked ? () => handleBookmark(job.id) : undefined}
                  onViewDetails={() => handleViewDetails(job)}
                />
              ))}
            </div>
            )}

            {/* PAGINATION */}
            {totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            )}
          </>
        )}
      </div>

      <JobDetailDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        job={
          selectedJob
            ? {
                ...selectedJob,
                upper_range: selectedJob.upper_range || null,
                lower_range: selectedJob.lower_range || null,
                custom_qualifications: selectedJob.custom_qualifications || [],
                salary: `${selectedJob.lower_range || 0} - ${selectedJob.upper_range || 0}`,
                skills: selectedJob.skills || [],
                matchPercentage: selectedJob.matchPercentage || 0,
              }
            : null
        }
      />
    </div>
  );
}
