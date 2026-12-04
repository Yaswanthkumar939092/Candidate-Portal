"use client";

import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useJobApp } from "@/lib/contexts/job-application-context";
import { formatStepLabel } from "@/lib/utils/job-application-display";

interface JobApplicationStepNavProps {
  currentStep: number;
  completedSteps: Set<string>;
  onStepChange: (index: number) => void;
  fieldProgress?: number;
  className?: string;
  onBackClick?: () => void;
  backLabel?: string;
}

/**
 * Sidebar navigation for the job application wizard.
 *
 * Mirrors the OnboardingStepNav design: blue header with title, subtitle,
 * and progress bar, followed by dynamic step items with status indicators
 * (active / completed / pending), and a "Back to Jobs" link at the bottom.
 */
export function JobApplicationStepNav({
  currentStep,
  completedSteps,
  onStepChange,
  fieldProgress,
  className,
  onBackClick,
  backLabel,
}: JobApplicationStepNavProps) {
  const { tabs } = useJobApp();

  const steps = [
    ...tabs.map((t: { tab: string }) => ({
      key: t.tab.toLowerCase().replace(/\s+/g, "_"),
      label: formatStepLabel(t.tab),
    })),
    { key: "review", label: "Review & Submit" },
  ];

  const totalSteps = steps.length;
  // Use field-level progress if provided, otherwise fall back to step-level
  const progressPercentage =
    fieldProgress !== undefined
      ? fieldProgress
      : totalSteps > 0
        ? Math.round((completedSteps.size / totalSteps) * 100)
        : 0;

  return (
    <nav
      className={cn(
        "flex h-full flex-col bg-card border-r border-border",
        className
      )}
      aria-label="Job application steps"
    >
      {/* Blue header */}
      <div className="bg-primary px-5 py-5">
        <h2 className="text-lg font-bold text-primary-foreground">
          Job Application
        </h2>
        <p className="mt-0.5 text-xs text-primary-foreground/80">
          Complete all steps to submit your application.
        </p>

        {/* Progress bar */}
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary-foreground/20">
            <div
              className="h-full rounded-full bg-primary-foreground transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <p className="mt-1 text-right text-[10px] text-primary-foreground/70">
            {progressPercentage}% complete
          </p>
        </div>
      </div>

      {/* Step list */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-0.5">
          {steps.map((step, index) => {
            const isCompleted = completedSteps.has(step.key);
            const isCurrent = index === currentStep;
            const isClickable = true;

            return (
              <button
                key={step.key}
                onClick={() => onStepChange(index)}
                disabled={false}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                  isClickable && "hover:bg-muted",
                  isCurrent &&
                    "bg-primary/10 text-primary font-medium",
                  isCompleted &&
                    !isCurrent &&
                    "text-success-text",
                  !isCompleted &&
                    !isCurrent &&
                    "text-muted-foreground",
                  !isClickable &&
                    "cursor-not-allowed text-muted-foreground/60"
                )}
                aria-current={isCurrent ? "step" : undefined}
              >
                {/* Step indicator */}
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                    isCompleted &&
                      "bg-success-bg text-success-text",
                    isCurrent &&
                      !isCompleted &&
                      "bg-primary text-primary-foreground",
                    !isCompleted &&
                      !isCurrent &&
                      "border border-border bg-muted text-muted-foreground"
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    index + 1
                  )}
                </span>

                <span className="truncate">{step.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Back to Jobs link */}
      <div className="border-t border-border px-5 py-4">
        {onBackClick ? (
          <button
            onClick={onBackClick}
            className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground cursor-pointer w-full text-left font-medium"
          >
            <ArrowLeft className="h-4 w-4" />
            {backLabel || "Back"}
          </button>
        ) : (
          <Link
            href="/open-jobs"
            className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Jobs
          </Link>
        )}
      </div>
    </nav>
  );
}