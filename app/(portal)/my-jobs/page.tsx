"use client";

import { Suspense, useState } from "react";
import {
  ChevronRight,
  Trash2,
  Building2,
  MapPin,
  Clock,
  Briefcase,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AppliedJobsTimeline } from "@/components/my-jobs/applied-jobs-timeline";
import { cn, formatDateDDMMYYYY } from "@/lib/utils";
import { useAuth } from "@/lib/contexts/auth-context";
import { useApplicantStatus } from "@/lib/hooks/useApplicantStatus";
import {
  useGetAllDrafts,
  useDeleteDraftJobApplicant,
} from "@/lib/hooks/useJobOpening";
import { useGetSavedJobs, useToggleSavedJob } from "@/lib/hooks/useSavedJobs";
import { JobMatchCard } from "@/components/jobs/job-match-card";
import { JobDetailDialog } from "@/components/jobs/job-detail-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { toast } from "sonner";
import { SAVED_AND_DRAFTS_ENABLED } from "@/lib/careers/milestone";
import { applyJobPath } from "@/lib/careers/job-route";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChooseJobDialog } from "@/components/jobs/choose-job-dialog";

// Mock data for draft applications removed in favor of real API

// useSearchParams needs a Suspense boundary for the build to prerender the page shell.
export default function MyJobsPage() {
  return (
    <Suspense fallback={null}>
      <MyJobsContent />
    </Suspense>
  );
}

function MyJobsContent() {
  const { user } = useAuth();
  const userEmail = user?.email || user?.user_metadata?.email || "";
  const { data: response, isLoading, error } = useApplicantStatus(userEmail);
  const {
    data: draftsResponse,
    isLoading: isLoadingDrafts,
    refetch: refetchDrafts,
  } = useGetAllDrafts(SAVED_AND_DRAFTS_ENABLED ? userEmail : "");
  const { mutate: deleteDraft, isPending: isDeletingDraft } =
    useDeleteDraftJobApplicant();
  const router = useRouter();
  const searchParams = useSearchParams();
  // A draft made from an email has no Job Opening: the candidate chooses one before resuming it.
  const [choosingJob, setChoosingJob] = useState(false);

  const apiData = response?.data;
  const drafts = draftsResponse?.data || [];

  const { data: savedJobsResponse, isLoading: isLoadingSaved } =
    useGetSavedJobs(SAVED_AND_DRAFTS_ENABLED ? userEmail : "");
  const savedJobsDetails = savedJobsResponse?.openings || savedJobsResponse?.saved_job_openings || [];
  const savedJobColumns = savedJobsResponse?.columns || [];

  const toggleSavedJobMutation = useToggleSavedJob();

  const [selectedJob, setSelectedJob] = useState<any | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [applyFormOpen, setApplyFormOpen] = useState(false);

  // Derive applied count from API applications array
  const appliedCount = apiData?.applications?.length ?? 0;
  const draftCount = drafts.length;
  const savedCount = savedJobsDetails.length;

  // The tab the candidate picked. Until they pick one, the page chooses: Applied Jobs, unless
  // there are no applications and at least one draft, then Draft Applications. The choice waits
  // for both lists to load so it does not flip as they arrive, and it stays on Applied Jobs when
  // the applications request failed (the error message is shown on that tab). A pick by the
  // candidate always wins.
  const [pickedTab, setPickedTab] = useState<"applied" | "drafts" | "saved" | null>(
    null,
  );
  const defaultTab: "applied" | "drafts" =
    !isLoading && !error && !isLoadingDrafts && appliedCount === 0 && draftCount > 0
      ? "drafts"
      : "applied";
  // A link such as Home's "application waiting" alert opens the page with ?tab=drafts (OPS-1110, TAB-9).
  // It counts as a choice made before the page loaded, so it beats the default but not a later click.
  const requestedTab: "drafts" | null =
    SAVED_AND_DRAFTS_ENABLED && searchParams?.get("tab") === "drafts" ? "drafts" : null;
  const activeTab = pickedTab ?? requestedTab ?? defaultTab;
  const setActiveTab = setPickedTab;

  const handleDeleteDraft = (jobId: string) => {
    deleteDraft(
      { email: userEmail, jobId },
      {
        onSuccess: () => {
          toast.success("Draft application discarded");
          refetchDrafts();
        },
        onError: () => {
          toast.error("Failed to discard draft");
        },
      },
    );
  };

  const handleBookmark = (jobId: string) => {
    toggleSavedJobMutation.mutate(
      { email: userEmail, jobId },
      {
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

  const handleViewDetails = (job: any) => {
    setSelectedJob({
      id: job.name,
      title: job.job_title || job.designation,
      company: job.company,
      location: job.location || job.custom_location || "Not specified",
      type: job.employment_type || "full-time",
      experience: job.custom_work_experience,
      lower_range: job.lower_range,
      upper_range: job.upper_range,
      description: job.description,
      status: job.status,
    });
    setDialogOpen(true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 py-8">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">My Jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your jobs, tasks, and requests, all in one place.
        </p>
      </div>

      {!SAVED_AND_DRAFTS_ENABLED && (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Saved jobs and draft applications are not available in this test.
        </p>
      )}

      {/* Tab bar */}
      <div className="flex items-center gap-6 border-b border-border">
        <button
          className={cn(
            "relative flex items-center gap-1.5 pb-2.5 text-sm font-medium transition-colors",
            activeTab === "applied"
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => setActiveTab("applied")}
        >
          Applied Jobs
          {appliedCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[10px]"
            >
              {appliedCount}
            </Badge>
          )}
          {activeTab === "applied" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
          )}
        </button>

        {SAVED_AND_DRAFTS_ENABLED && (
        <button
          className={cn(
            "relative flex items-center gap-1.5 pb-2.5 text-sm font-medium transition-colors",
            activeTab === "drafts"
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => setActiveTab("drafts")}
        >
          Draft Applications
          {draftCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[10px]"
            >
              {draftCount}
            </Badge>
          )}
          {activeTab === "drafts" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
          )}
        </button>
        )}

        {SAVED_AND_DRAFTS_ENABLED && (
        <button
          className={cn(
            "relative flex items-center gap-1.5 pb-2.5 text-sm font-medium transition-colors",
            activeTab === "saved"
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => setActiveTab("saved")}
        >
          Saved Jobs
          {savedCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[10px]"
            >
              {savedCount}
            </Badge>
          )}
          {activeTab === "saved" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
          )}
        </button>
        )}
      </div>

      {/* Applied Jobs Tab */}
      {activeTab === "applied" && (
        <div className="space-y-4">
          {/* Filter */}

          {/* Loading state */}
          {isLoading && (
            <p className="text-sm text-muted-foreground">
              Loading your applications…
            </p>
          )}

          {/* Error state */}
          {error && (
            <p className="text-sm text-destructive">
              Could not load applications: {(error as Error).message}
            </p>
          )}

          {/* Empty state */}
          {!isLoading && !error && appliedCount === 0 && (
            <EmptyState
              title="No Applications Yet"
              description="No applications yet. Start browsing open jobs to apply."
            />
          )}

          {/* Applications list — pass full apiData down */}
          {!isLoading &&
            !error &&
            apiData &&
            apiData.applications.length > 0 && (
              <AppliedJobsTimeline
                applicantName={apiData.name}
                applications={apiData.applications}
              />
            )}
        </div>
      )}

      {/* Draft Applications Tab */}
      {activeTab === "drafts" && (
        <div className="space-y-4">
          {isLoadingDrafts ? (
            <p className="text-sm text-muted-foreground text-center py-12">
              Loading draft applications...
            </p>
          ) : drafts.length === 0 ? (
            <EmptyState
              title="No Draft Applications"
              description="No draft applications. When you start an application without finishing, it will appear here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {drafts.map((draft: any) => (
                <Card key={draft.name} className="transition-shadow hover:shadow-md h-full flex flex-col justify-between">
                  <CardContent className="flex flex-col h-full space-y-3 pt-1">
                    <div className="flex-1 space-y-3">
                      {/* Job info */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="text-base font-semibold text-foreground">
                            {draft.job_title || draft.job_opening || "Application started from your email"}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            {draft.company && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                                <Building2 className="h-3 w-3" />
                                {draft.company}
                              </span>
                            )}
                            {draft.location && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                                <MapPin className="h-3 w-3" />
                                {draft.location}
                              </span>
                            )}
                            {draft.experience && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {draft.experience}
                              </span>
                            )}
                            {draft.employment_type && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                                <Briefcase className="h-3 w-3" />
                                {draft.employment_type}
                              </span>
                            )}
                            {(draft.creation || draft.modified || draft.date) && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatDateDDMMYYYY(draft.creation || draft.modified || draft.date, "-")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-muted-foreground">
                          Application Progress
                        </p>
                        <div className="flex items-center gap-3">
                          <Progress
                            value={draft.progress?.percentage || 0}
                            className="h-2 flex-1"
                          />
                          <span className="shrink-0 text-sm font-semibold text-primary">
                            {draft.progress?.percentage || 0}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-1">
                      {/* A draft with no opening is HR's intake record (made from an email): it is not discarded here. */}
                      {draft.job_opening ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() => handleDeleteDraft(draft.job_opening)}
                          disabled={isDeletingDraft}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive focus:ring-destructive"
                          title="Discard Draft"
                          aria-label="Discard Draft"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                        <span aria-hidden="true" />
                      )}
                      {draft.job_opening ? (
                        <Button size="sm" className="gap-1" asChild>
                          <Link href={applyJobPath(draft.job_opening)}>
                            Resume Application
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      ) : (
                        <Button size="sm" className="gap-1" onClick={() => setChoosingJob(true)}>
                          Choose a job
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Saved Jobs Tab */}
      {activeTab === "saved" && (
        <div className="space-y-4">
          {isLoadingSaved ? (
            <p className="text-sm text-muted-foreground text-center py-12">
              Loading saved jobs...
            </p>
          ) : savedJobsDetails.length === 0 ? (
            <EmptyState
              title="No Saved Jobs"
              description="No saved jobs. Start browsing open jobs to save opportunities."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {savedJobsDetails.map((job: any) => {
                let columnFields: Array<{ label: string; value: string }> | undefined = undefined;
                if (savedJobColumns && savedJobColumns.length > 0) {
                  const displayColumns = savedJobColumns.filter(
                    (col: any) => col.value_key !== "name" && col.value_key !== "job_title",
                  );
                  columnFields = displayColumns
                    .map((col: any) => {
                      let val = String(job[col.value_key] ?? "");
                      if ((col.value_key === "posted_on" || col.value_key.toLowerCase().includes("date")) && val) {
                        val = formatDateDDMMYYYY(val, "-");
                      }
                      return {
                        label: col.label,
                        value: val,
                      };
                    })
                    .filter((f: any) => f.value !== "" && f.value !== "null");
                }
                const mappedJob = {
                  id: job.name,
                  title: job.job_title || job.designation,
                  company: job.company,
                  location:
                    job.location || job.custom_location || "Not specified",
                  type: job.employment_type || "full-time",
                  experience: job.custom_work_experience,
                  salary:
                    job.lower_range && job.upper_range
                      ? `${job.lower_range} - ${job.upper_range} LPA`
                      : "",
                  skills: job.skills ? job.skills.map((s: any) => s.skill) : [],
                  matchPercentage: 0,
                };
                return (
                  <JobMatchCard
                    key={job.name}
                    job={mappedJob}
                    columnFields={columnFields}
                    isBookmarked={true}
                    onBookmark={() => handleBookmark(job.name)}
                    onViewDetails={() => handleViewDetails(job)}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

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
                salary: `${selectedJob.lower_range || 0} - ${selectedJob.upper_range || 0} LPA`,
                skills: selectedJob.skills || [],
                matchPercentage: selectedJob.matchPercentage || 0,
              }
            : null
        }
      />
    {choosingJob && (
        <ChooseJobDialog
          open
          onOpenChange={setChoosingJob}
          email={userEmail}
          onChoose={(jobOpening) => {
            setChoosingJob(false);
            router.push(applyJobPath(jobOpening));
          }}
        />
      )}
    </div>
  );
}
