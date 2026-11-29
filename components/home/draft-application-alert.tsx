"use client";

import Link from "next/link";
import { ChevronRight, FileClock } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useGetAllDrafts } from "@/lib/hooks/useJobOpening";
import { SAVED_AND_DRAFTS_ENABLED } from "@/lib/careers/milestone";
import { applyJobPath } from "@/lib/careers/job-route";

/** My Jobs with the Draft Applications tab open (read by `app/(portal)/my-jobs/page.tsx`). */
export const DRAFT_APPLICATIONS_PATH = "/my-jobs?tab=drafts";

/** Texts that stand for "no opening", compared in lower case ("NULL" and "None" count too). */
const UNUSABLE_OPENING_TEXT = ["null", "undefined", "none"];

/**
 * A Job Opening id that can go into the apply-page link. A draft made from an e-mail has none:
 * the backend sends null, an empty string, or in some paths the text "null" (any letter case).
 */
function usableOpening(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  if (id === "" || UNUSABLE_OPENING_TEXT.includes(id.toLowerCase())) return null;
  return id;
}

interface DraftApplicationAlertProps {
  /** The signed-in candidate's e-mail; with none, no request is made and nothing shows. */
  email: string;
}

/**
 * Alert at the top of Home when the candidate has an application waiting in Draft.
 *
 * - One draft with an opening: names the job and links to its apply page, so the candidate
 *   continues the same draft.
 * - One draft with no opening, or several drafts: links to My Jobs on Draft Applications.
 * - No draft, still loading, or a failed request: renders nothing (no error banner on Home).
 */
export function DraftApplicationAlert({ email }: DraftApplicationAlertProps) {
  const { data, isLoading, isError } = useGetAllDrafts(
    SAVED_AND_DRAFTS_ENABLED ? email : "",
  );

  if (isLoading || isError) return null;
  const drafts: any[] = Array.isArray(data?.data) ? data.data : [];
  if (drafts.length === 0) return null;

  const single = drafts.length === 1 ? drafts[0] : null;
  const opening = usableOpening(single?.job_opening);

  let message = `You have ${drafts.length} applications waiting to be completed.`;
  let href = DRAFT_APPLICATIONS_PATH;
  let action = "View drafts";
  if (single) {
    message = "You have an application waiting to be completed.";
    if (opening) {
      href = applyJobPath(opening);
      action = "Continue application";
    }
  }
  const jobName = opening ? single?.job_title || opening : null;

  return (
    <Alert className="flex flex-col gap-3 border-primary/30 bg-primary/5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <FileClock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <AlertDescription className="text-foreground">
          <p className="font-medium">{message}</p>
          {jobName && (
            <p className="mt-0.5 text-muted-foreground">{jobName}</p>
          )}
        </AlertDescription>
      </div>
      <Button size="sm" className="gap-1 self-start sm:self-auto" asChild>
        <Link href={href}>
          {action}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
    </Alert>
  );
}
