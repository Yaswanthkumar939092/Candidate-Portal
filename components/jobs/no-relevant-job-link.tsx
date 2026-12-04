"use client";

import Link from "next/link";
import { useUnassignedPoolConfig } from "@/lib/hooks/useUnassignedPool";

export const NO_RELEVANT_JOB_PATH = "/open-jobs/no-relevant-job";

/** Shown on Open Jobs only while Recruitment Settings has the page on; any failure hides it. */
export function NoRelevantJobLink() {
  const { data } = useUnassignedPoolConfig();
  if (!data?.enabled) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Can&apos;t find a relevant job?{" "}
      <Link href={NO_RELEVANT_JOB_PATH} className="font-medium text-primary underline-offset-4 hover:underline">
        Share your resume
      </Link>{" "}
      and recruiters can contact you about future openings.
    </p>
  );
}
