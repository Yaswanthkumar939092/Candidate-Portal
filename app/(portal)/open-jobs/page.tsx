"use client";

import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { ResumeMatchPanel } from "@/components/jobs/resume-match-panel";
import { useMatchResume, useResumeMatchConfig } from "@/lib/hooks/useResumeMatch";
import {
  filterMatchRows,
  bestMatchId,
  matchRowToJob,
  type MatchedJob,
  type ResumeMatchResult,
} from "@/lib/careers/resume-match";
import { JobMatchRow } from "@/components/jobs/job-match-row";
import { JobDetailDialog } from "@/components/jobs/job-detail-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useInfiniteJobOpenings, useOpenJobFilters } from "@/lib/hooks/useJobOpening";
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


// Jobs per server page, and rows added to the ranked list per scroll (RM-15, RM-16).
const PAGE_SIZE = 12;

// ---------------------------------------------------------------------------
// Load more as the end of the list comes into view (no pager)
// ---------------------------------------------------------------------------
function LoadMore({ count, loading, onLoad }: { count: number; loading: boolean; onLoad: () => void }) {
  const marker = useRef<HTMLDivElement>(null);
  const latest = useRef(onLoad);
  useEffect(() => {
    latest.current = onLoad;
  }, [onLoad]);
  const canObserve = typeof window !== "undefined" && typeof window.IntersectionObserver === "function";

  // Observed again whenever the list grows or a load ends, so a page too short to fill the screen
  // (or one that added nothing new) still asks for the next: a new observer reports at once
  // whether the marker is already in view.
  useEffect(() => {
    if (!canObserve || !marker.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) latest.current();
      },
      { rootMargin: "0px 0px 400px 0px" },
    );
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [canObserve, count, loading]);

  return (
    <div ref={marker} className="flex justify-center py-2" data-testid="load-more">
      {loading ? (
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading more jobs…
        </span>
      ) : (
        !canObserve && (
          <Button variant="outline" size="sm" onClick={onLoad}>
            Show more jobs
          </Button>
        )
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
export default function OpenJobsPage() {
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

  const {
    data: listPages,
    isLoading: isListLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteJobOpenings({
    limit: PAGE_SIZE,
    searchTerm: debouncedSearch || undefined,
    email: userEmail || undefined,
    enabled: !ranked,
    filters: jobFilters,
  });
  const isLoading = !ranked && isListLoading;
  // Every page read so far, in order. A job that moved onto the next page while the candidate
  // scrolled (the list changed between two reads) is kept where it first appeared (RM-15).
  const jobOpenings = useMemo(() => {
    const seen = new Set<string>();
    const out: CustomJobOpening[] = [];
    for (const pageData of listPages?.pages ?? []) {
      for (const opening of pageData?.openings ?? []) {
        if (seen.has(opening.name)) continue;
        seen.add(opening.name);
        out.push(opening);
      }
    }
    return out;
  }, [listPages]);
  const listTotal = listPages?.pages?.[0]?.pagination?.total;

  // Resume drop: the server parses the resume and returns every open job ranked by match %
  // (PWHR-3056). Shown only when Recruitment Settings > Resume Job Match is on.
  const { data: matchConfig } = useResumeMatchConfig();
  const { mutate: runMatchRequest, isPending: matching } = useMatchResume();
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  // Counts resume matches, so a new match shows its first rows again (RM-16).
  const [matchRun, setMatchRun] = useState(0);

  const runMatch = useCallback(
    (file: File) => {
      setResumeFile(file);
      setMatchError(null);
      runMatchRequest(file, {
        onSuccess: (result) => {
          setRanked(result);
          setMatchRun((run) => run + 1);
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

  // A new search or filter is a new list query, read again from its first page (RM-15).
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchText(value);
    // Debounce the search to avoid hammering the API on every keystroke
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
    }, 400);
  };

  const handleFiltersChange = (next: OpenJobFilters) => {
    setJobFilters(next);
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

  // RM-17: the chips of a plain row, each only when the job has it; the salary only when given.
  const plainColumnData = useMemo(() => {
    const map = new Map<string, Array<{ label: string; value: string }>>();
    for (const opening of jobOpenings) {
      const salary =
        opening.custom_salary ||
        (opening.lower_range && opening.upper_range ? `${opening.lower_range} - ${opening.upper_range}` : "");
      map.set(
        opening.name,
        [
          { label: "Company", value: opening.company ?? "" },
          { label: "Location", value: opening.location ?? "" },
          { label: "Department", value: opening.department ?? "" },
          { label: "Employment Type", value: opening.employment_type ?? "" },
          { label: "Salary", value: salary ? String(salary) : "" },
        ].filter((f) => f.value),
      );
    }
    return map;
  }, [jobOpenings]);

  // With a resume matched, the list is the server's ranking (best match first, ties in the usual
  // order). The search box and filters narrow it without changing that order, and it is shown
  // PAGE_SIZE rows at a time, more as the candidate scrolls (RM-16). Without one, the list is the
  // server-searched list, read a page at a time (RM-15).
  const rankedRows = useMemo(
    () => (ranked ? filterMatchRows(ranked.openings, debouncedSearch, jobFilters) : []),
    [ranked, debouncedSearch, jobFilters],
  );
  // How many ranked rows are shown, kept per match, search and filters, so a change starts again at PAGE_SIZE.
  const rankedKey = `${matchRun}|${debouncedSearch}|${JSON.stringify(jobFilters)}`;
  const [rankedShown, setRankedShown] = useState({ key: "", count: PAGE_SIZE });
  const rankedCount = rankedShown.key === rankedKey ? rankedShown.count : PAGE_SIZE;

  const filteredJobs: MatchedJob[] = useMemo(() => {
    if (!ranked) return mappedJobs;
    return rankedRows.slice(0, rankedCount).map(matchRowToJob);
  }, [ranked, mappedJobs, rankedRows, rankedCount]);

  const hasMore = ranked ? rankedCount < rankedRows.length : !!hasNextPage;
  const loadMore = useCallback(() => {
    if (ranked) {
      setRankedShown({ key: rankedKey, count: rankedCount + PAGE_SIZE });
    } else if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [ranked, rankedKey, rankedCount, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const jobCount = ranked ? rankedRows.length : listTotal;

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
          {typeof jobCount === "number" && !isLoading && (
            <span className="self-start text-sm text-muted-foreground sm:self-center" aria-live="polite">
              {jobCount} {jobCount === 1 ? "job" : "jobs"}
            </span>
          )}
        </div>

        <OpenJobsFilters options={filterOptions} value={jobFilters} onChange={handleFiltersChange} />

        {/* JOB LIST */}
        {isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="grid grid-cols-1 items-center gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_auto] sm:px-5">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-2/5" />
                  <div className="flex flex-wrap gap-1.5">
                    <Skeleton className="h-5 w-24 rounded-full" />
                    <Skeleton className="h-5 w-32 rounded-full" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                </div>
                <Skeleton className="h-9 w-28 rounded-md" />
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
            <div data-testid="job-list" data-layout="rows" className="flex flex-col gap-3">
              {filteredJobs.map((job) =>
                ranked ? (
                  <JobMatchRow
                    key={job.id}
                    job={job}
                    columnFields={matchColumnFields(job)}
                    bestMatch={job.id === bestMatch}
                    onViewDetails={() => handleViewDetails(job)}
                  />
                ) : (
                  <JobMatchRow
                    key={job.id}
                    job={job}
                    columnFields={plainColumnData.get(job.id)}
                    isBookmarked={job.saved ?? false}
                    isBookmarkPending={pendingBookmarkId === job.id}
                    onBookmark={SAVED_AND_DRAFTS_ENABLED ? () => handleBookmark(job.id) : undefined}
                    onViewDetails={() => handleViewDetails(job)}
                  />
                ),
              )}
            </div>

            {hasMore && (
              <LoadMore count={filteredJobs.length} loading={!ranked && isFetchingNextPage} onLoad={loadMore} />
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
