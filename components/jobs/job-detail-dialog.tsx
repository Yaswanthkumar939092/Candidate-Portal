"use client";

import {
  MapPin,
  Building2,
  Clock,
  IndianRupee,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";
import { SalaryDisplay } from "@/components/ui/amount";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import Link from "next/link";
import { useEffect, useState } from "react";
import { JobOpeningService } from "@/lib/services/jobOpeningService";
import { applyJobPath } from "@/lib/careers/job-route";

interface JobDetailDialogProps {
  job: {
    upper_range: number | string | null;
    lower_range: number | string | null;
    custom_qualifications: string[];
    id: string;
    title: string;
    company: string;
    location: string;
    experience: string;
    salary: string;
    type: string;
    skills: string[];
    matchPercentage: number;
    description?: string;
    requirements?: string[];
    applied?: boolean;
  } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply?: (open: boolean) => void;
  openApplyForm?: boolean;
  /** Where Apply leads. Defaults to the portal application page; public pages point it at login. */
  applyHref?: string;
}

/**
 * @param job - The job object with detail fields
 * @param open - Whether the dialog is open
 * @param onOpenChange - Callback to toggle dialog
 * @param onApply - Callback when user clicks Apply
 */
export function JobDetailDialog({
  job,
  open,
  onOpenChange,
  applyHref,
}: JobDetailDialogProps) {
  const jobId = job?.id;
  const hasDescription = !!job?.description;
  // The list API leaves the description out, so a card opens this dialog with an
  // empty one. Read it from the opening itself, once, when the dialog opens (OPS-1100).
  const [fetched, setFetched] = useState<{ id: string; text: string | null } | null>(null);

  useEffect(() => {
    if (!open || !jobId || hasDescription) return;
    let cancelled = false;
    JobOpeningService.getOpeningDescription(jobId)
      .then((text) => {
        if (!cancelled) setFetched({ id: jobId, text });
      })
      .catch(() => {
        if (!cancelled) setFetched({ id: jobId, text: null });
      });
    return () => {
      cancelled = true;
    };
  }, [open, jobId, hasDescription]);

  if (!job) return null;

  const descriptionHtml = job.description || (fetched?.id === job.id ? fetched.text : "") || "";
  const descriptionLoading = !hasDescription && open && fetched?.id !== job.id;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg md:max-w-3xl w-full lg:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="text-lg">{job.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {job.company}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {job.location}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {job.type}
            </span>
            {job.upper_range ? (
              <span className="inline-flex items-center gap-1">
                <IndianRupee className="h-3 w-3" />
                <SalaryDisplay value={`${job.lower_range || 0} - ${job.upper_range} LPA`} />
              </span>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <Separator />

        {/* Job Description */}
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-foreground">
            Job Description
          </h4>
          <>
            <style>{`
    .ql-editor li[data-list="bullet"] {
      list-style-type: disc;
      margin-left: 1.25rem;
     
    }

    .ql-editor li[data-list="ordered"] {
      list-style-type: decimal;
      margin-left: 1.25rem;
     
    }

    .ql-editor .ql-ui {
      display: none;
    }

    .ql-editor ol,
    .ql-editor ul {
      padding-left: 1.25rem;
    }

    .ql-editor h1,
    .ql-editor h2,
    .ql-editor h3,
    .ql-editor h4,
    .ql-editor h5,
    .ql-editor h6 {
      font-weight: bold;
    }
  `}</style>

            {descriptionLoading ? (
              <p className="text-sm text-muted-foreground">Loading job description…</p>
            ) : descriptionHtml ? (
              <div
                className="ql-editor prose prose-sm max-w-none text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: descriptionHtml }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                The job description for this opening is not available yet.
              </p>
            )}
          </>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {job.applied ? (
            <Button size="sm" asChild className="gap-1">
              <Link href="/my-jobs">
                Applied
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          ) : (
            <Button size="sm" asChild className="hover:cursor-pointer gap-1 ">
              <Link href={applyHref ?? applyJobPath(job.id)}>
                Apply
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
