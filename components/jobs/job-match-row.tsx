"use client";

import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  IndianRupee,
  Info,
  Loader2,
  MapPin,
} from "lucide-react";
import { SalaryDisplay } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isMatchedSkill, matchTier, type MatchedJob, type MatchTier } from "@/lib/careers/resume-match";

/**
 * One job on the Open Jobs list (docs/spec/features/open-jobs-resume-match.md, RM-10..RM-13,
 * RM-17): a full-width row. With a resume matched it has the match block on the right; everything
 * in that block comes from the server's match answer, nothing is scored here. Without one it has
 * no match block and may offer the bookmark.
 */
interface JobMatchRowProps {
  job: MatchedJob;
  /** Label + value chips (company, location, department, employment type, salary). */
  columnFields?: Array<{ label: string; value: string }>;
  /** The server's first-ranked job (RM-12). */
  bestMatch?: boolean;
  onViewDetails?: () => void;
  /** Plain list only (RM-9): unset, no bookmark is offered. */
  onBookmark?: () => void;
  isBookmarked?: boolean;
  isBookmarkPending?: boolean;
}

const CHIP_ICONS: Record<string, React.ElementType> = {
  Company: Building2,
  Location: MapPin,
  Department: Briefcase,
  "Employment Type": Clock,
  Salary: IndianRupee,
};

const TIER_TEXT: Record<MatchTier, string> = {
  high: "text-emerald-600 dark:text-emerald-400",
  medium: "text-amber-600 dark:text-amber-400",
  low: "text-muted-foreground",
};

const TIER_BAR: Record<MatchTier, string> = {
  high: "bg-emerald-500",
  medium: "bg-amber-500",
  low: "bg-muted-foreground/50",
};

export function JobMatchRow({
  job,
  columnFields,
  bestMatch = false,
  onViewDetails,
  onBookmark,
  isBookmarked = false,
  isBookmarkPending = false,
}: JobMatchRowProps) {
  const showMatch = job.matchShown ?? job.matchPercentage > 0;
  const percentage = Math.max(0, Math.min(100, Math.round(job.matchPercentage)));
  const tier = matchTier(percentage);

  return (
    <article
      aria-label={job.title}
      data-best-match={bestMatch ? "true" : undefined}
      className={cn(
        "grid grid-cols-1 items-center gap-x-6 gap-y-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md sm:grid-cols-[1fr_auto] sm:px-5",
        bestMatch && "border-primary ring-[3px] ring-primary/15",
      )}
    >
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-foreground">{job.title}</h3>
          {bestMatch && (
            <span className="inline-block rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
              Best match
            </span>
          )}
        </div>

        {columnFields && columnFields.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {columnFields.map((field) => {
              const Icon = CHIP_ICONS[field.label] || Info;
              return (
                <span
                  key={field.label}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {field.label === "Salary" ? <SalaryDisplay value={field.value} /> : field.value}
                </span>
              );
            })}
          </div>
        )}

        {job.skills.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {job.skills.map((skill) => {
              const matched = isMatchedSkill(skill, job.matchedSkills);
              return (
                <li key={skill} data-matched={matched ? "true" : "false"}>
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 text-xs font-normal",
                      matched && "border-primary bg-primary/10 font-semibold text-primary",
                    )}
                  >
                    {matched && <Check className="h-3 w-3" aria-hidden="true" />}
                    {skill}
                    {matched && <span className="sr-only">(matched)</span>}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-5 sm:justify-end">
        {showMatch && (
          <div className="w-32 text-left sm:text-right">
            <div className={cn("text-2xl font-bold leading-none", TIER_TEXT[tier])}>{percentage}%</div>
            <div className="mt-0.5 text-[11.5px] text-muted-foreground">match with resume</div>
            <div
              role="progressbar"
              aria-label="Match with resume"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
              data-tier={tier}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn("h-full rounded-full transition-[width] duration-500", TIER_BAR[tier])}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        )}
        <div className="flex items-center gap-2">
          {job.applied && (
            <span className="inline-flex items-center gap-1 text-xs text-primary">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Applied
            </span>
          )}
          <Button size="sm" onClick={() => onViewDetails?.()}>
            View Details
          </Button>
          {onBookmark && (
            <Button
              variant="outline"
              size="icon-sm"
              disabled={isBookmarkPending}
              onClick={() => onBookmark()}
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark job"}
            >
              {isBookmarkPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isBookmarked ? (
                <BookmarkCheck className="h-4 w-4 text-primary" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
