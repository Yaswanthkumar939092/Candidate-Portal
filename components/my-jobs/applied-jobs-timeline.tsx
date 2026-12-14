"use client"

import { Check, X, Building2, MapPin, Clock, Briefcase, CalendarDays, User } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn, formatDateDDMMYYYY } from "@/lib/utils"
import React from "react"
import { ViewApplicationModal } from "./view-application-modal"
import { APPLICATION_DETAIL_ENABLED } from "@/lib/careers/milestone"

// ─────────────────────────────────────────────
// Types — mirroring the API response shape
// ─────────────────────────────────────────────

export interface ApiFlag {
  status: string
  flag: boolean
  date: string | null
}

export interface ApiJob {
  designation: string
  company: string | null
  location: string | null
  experience_range: string | null
  employment_type: string | null
}

export interface ApiApplication {
  id: string
  applied_on: string
  job: ApiJob
  status: string
  flags: ApiFlag[]
}

interface AppliedJobsTimelineProps {
  applicantName: string
  applications: ApiApplication[]
  className?: string
}

// ─────────────────────────────────────────────
// ApplicationStageBadge
// ─────────────────────────────────────────────

type ApplicationStage =
  | "pending"
  | "reviewing"
  | "interviewing"
  | "offered"
  | "rejected"
  | "withdrawn"

const STAGE_STYLES: Record<
  ApplicationStage,
  { label: string; className: string }
> = {
  pending: {
    label: "Applied",
    className:
      "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  },
  reviewing: {
    label: "In Review",
    className:
      "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  },
  interviewing: {
    label: "Interview",
    className:
      "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  },
  offered: {
    label: "Offered",
    className:
      "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  },
  rejected: {
    label: "Rejected",
    className:
      "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  },
  withdrawn: {
    label: "Withdrawn",
    className:
      "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
  },
}

// Map API status strings → UI stage
const FLAG_STATUS_MAP: Record<string, ApplicationStage> = {
  Open: "pending",
  Screening: "reviewing",
  Replied: "reviewing",
  Interview: "interviewing",
  Hold: "interviewing",
  Approvals: "offered",
  Accepted: "offered",
  Rejected: "rejected",
}

/**
 * Derive the current badge stage from the application's flags array.
 * Uses the last flag where flag === true.
 */
function mapFlagsToStage(flags: ApiFlag[]): ApplicationStage {
  if (!flags || !Array.isArray(flags)) return "pending"
  const activeFlags = flags.filter((f) => f?.flag)
  if (!activeFlags.length) return "pending"
  const last = activeFlags[activeFlags.length - 1]
  return FLAG_STATUS_MAP[last?.status] ?? "pending"
}

const ACCEPTED_STATUS = "Accepted"
const REJECTED_STATUS = "Rejected"

/**
 * The pipeline carries both possible outcomes, but only one of them can happen.
 * Show the outcome the candidate actually reached and drop the other, so a
 * rejected application never advertises an "Accepted" step and vice versa.
 * While the application is still in progress neither has happened yet, so we
 * keep "Accepted" as the pending destination and hide "Rejected".
 */
function visibleFlags(flags: ApiFlag[]): ApiFlag[] {
  if (!flags || !Array.isArray(flags)) return []

  const isRejected = flags.some((f) => f?.status === REJECTED_STATUS && f.flag)
  const droppedStatus = isRejected ? ACCEPTED_STATUS : REJECTED_STATUS

  return flags.filter((f) => f?.status !== droppedStatus)
}

function ApplicationStageBadge({
  stage,
  className,
}: {
  stage: ApplicationStage
  className?: string
}) {
  const config = STAGE_STYLES[stage] ?? STAGE_STYLES.pending
  return (
    <Badge
      variant="secondary"
      className={cn("border-transparent", config.className, className)}
    >
      {config.label}
    </Badge>
  )
}

/**
 * One React key per card (docs/spec/features/my-jobs-applied-list.md, APL-1). The id is the
 * backend receipt, which is the same for two applications of one candidate to one opening; a
 * repeated id gets "#2", "#3"... in list order, while a unique id stays the key as it is.
 */
function cardKeys(ids: string[]): string[] {
  const seen = new Map<string, number>()
  return ids.map((id) => {
    const count = (seen.get(id) ?? 0) + 1
    seen.set(id, count)
    return count === 1 ? id : `${id}#${count}`
  })
}

// ─────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────

export function AppliedJobsTimeline({
  applicantName,
  applications,
  className,
}: AppliedJobsTimelineProps) {
  const [selectedApplication, setSelectedApplication] = React.useState<string | null>(null)
  const keys = React.useMemo(() => cardKeys(applications.map((app) => app.id)), [applications])

  return (
    <div className={cn("space-y-4", className)}>
      {applications.map((app, index) => {
        const stage = mapFlagsToStage(app.flags)
        const flags = visibleFlags(app.flags)
        const { designation, company, location, experience_range, employment_type } = app.job
        return (
          <Card key={keys[index]} className="shadow-sm">
            <CardContent className="space-y-5">
              {/* ── Header ── */}
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-semibold text-foreground">
                  {designation}
                </h3>
                <ApplicationStageBadge stage={stage} className="shrink-0" />
              </div>

              {/* ── Job Details Grid ── */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-border bg-muted/40 p-4 sm:grid-cols-4">
                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <Building2 className="h-3 w-3" />
                    Company
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {company ?? <span className="text-muted-foreground italic">Not specified</span>}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <MapPin className="h-3 w-3" />
                    Location
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {location ?? <span className="text-muted-foreground italic">Not specified</span>}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    Experience
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {experience_range ?? <span className="text-muted-foreground italic">Not specified</span>}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <Briefcase className="h-3 w-3" />
                    Job Type
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {employment_type ?? <span className="text-muted-foreground italic">Not specified</span>}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <User className="h-3 w-3" />
                    Applicant
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {applicantName || <span className="text-muted-foreground italic">—</span>}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <CalendarDays className="h-3 w-3" />
                    Applied On
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {app.applied_on ? formatDateDDMMYYYY(app.applied_on, "-") : <span className="text-muted-foreground italic">—</span>}
                  </span>
                </div>
              </div>

              {/* ── Timeline from flags ── */}
              <div className="px-2">
                <div className="grid grid-cols-6 md:grid-cols-8 xl:grid-cols-12 items-center">
                  {flags.map((flag, idx) => {
                    const isActive = flag.flag
                    const prevFlag = idx > 0 ? flags[idx - 1] : undefined
                    const prevActive = prevFlag ? prevFlag.flag : false
                    // A reached "Rejected" node is an outcome, not a cleared step.
                    const isFailure = isActive && flag.status === REJECTED_STATUS

                    return (
                      <React.Fragment key={flag.status}>
                        {/* Left connector line (before first node, skip) */}
                        {idx > 0 && (
                          <div className="relative h-1 flex-1">
                            <div className="absolute inset-0 rounded-full bg-muted" />
                            {prevActive && (
                              <div
                                className={cn(
                                  "absolute inset-0 rounded-full",
                                  isFailure ? "bg-red-500" : "bg-green-500"
                                )}
                              />
                            )}
                          </div>
                        )}

                        {/* Node + label stacked, but node stays in the flex row */}
                        <div className="flex flex-col items-center mt-10">
                          {/* Node circle */}
                          {isFailure ? (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-500">
                              <X className="h-4 w-4 text-white" />
                            </div>
                          ) : isActive ? (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-500">
                              <Check className="h-4 w-4 text-white" />
                            </div>
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-border bg-card dark:bg-background text-xs text-muted-foreground">
                              {idx + 1}
                            </div>
                          )}

                          {/* Label below — does NOT affect line alignment */}
                          <span
                            className={cn(
                              "mt-2 text-center text-xs font-medium whitespace-nowrap",
                              isFailure
                                ? "text-red-600 dark:text-red-400"
                                : isActive
                                  ? "text-foreground"
                                  : "text-muted-foreground/50"
                            )}
                          >
                            {flag.status}
                          </span>

                          {isActive && flag.date ? (
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                              {formatDateDDMMYYYY(flag.date, "-")}
                            </span>
                          ) : (
                            <span className="text-[10px] invisible">—</span>
                          )}
                        </div>
                      </React.Fragment>
                    )
                  })}
                </div>
              </div>

              {/* ── Action ── */}
              {APPLICATION_DETAIL_ENABLED && (
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedApplication(app.id)}
                  >
                    View Application
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}

      {APPLICATION_DETAIL_ENABLED && (
        <ViewApplicationModal
          jobApplicantName={selectedApplication}
          isOpen={!!selectedApplication}
          onClose={() => setSelectedApplication(null)}
        />
      )}
    </div>
  )
}