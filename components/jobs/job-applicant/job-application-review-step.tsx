"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  AlertCircle,
  Info,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useJobApp } from "@/lib/contexts/job-application-context";
import { useAuth } from "@/lib/contexts/auth-context";
import { applyJobPath } from "@/lib/careers/job-route";
import {
  useCreateJobApplicant,
} from "@/lib/hooks/useJobOpening";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { cn, isMonetaryField } from "@/lib/utils";
import { AmountDisplay } from "@/components/ui/amount";
import {
  reviewDeclarationSchema,
  type ReviewDeclarationData,
} from "@/lib/validation/onboarding-schemas";
import { validateJobAppField } from "@/lib/validation/job-application-validation";
import {
  buildReviewSummary,
  formatFieldValue,
  formatStepLabel,
} from "@/lib/utils/job-application-display";

interface JobApplicationReviewStepProps {
  completedSteps: Set<string>;
  goToStep: (index: number) => void;
  onPrev: () => void;
  jobID: string;
  onSubmitSuccess?: () => void;
  isCampus?: boolean;
  /** Set when the candidate may not apply (JAF-8): shown here and Submit stays disabled. */
  applyBlockedMessage?: string | null;
}

export function JobApplicationReviewStep({
  completedSteps: _completedSteps,
  goToStep,
  onPrev,
  jobID,
  onSubmitSuccess,
  isCampus = false,
  applyBlockedMessage = null,
}: JobApplicationReviewStepProps) {
  const { tabs, stepData } = useJobApp();
  const { user } = useAuth();
  const { mutate: createApplicant, isPending } = useCreateJobApplicant();
  const router = useRouter();
  const searchParams = useSearchParams();
  const campusInvite = searchParams.get("campus_invite");
  const userEmail = user?.email || user?.user_metadata?.email || "";
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const {
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ReviewDeclarationData>({
    resolver: zodResolver(reviewDeclarationSchema),
    defaultValues: {
      declaration_accepted: undefined as unknown as true,
    },
  });

  const declarationAccepted = watch("declaration_accepted");

  // Required fields left empty, and filled fields that break a field rule (e.g. a CTC under
  // 6 digits, JAF-6). A draft can pre-fill a step the candidate never re-validated, so the
  // review step checks both before it lets the application go.
  const getStepProblems = (tab: any, key: string) => {
    const data = stepData[key] || {};
    const missing: string[] = [];
    const invalid: string[] = [];
    tab.sections.forEach((section: any) => {
      section.fields.forEach((field: any) => {
        if (field.hidden) return;
        const val = data[field.fieldname];
        if (field.reqd || field.is_mandatory) {
          if (val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0)) {
            missing.push(field.label);
            return;
          }
        }
        const ruleError = validateJobAppField(field, val);
        if (ruleError) invalid.push(ruleError.message);
      });
    });
    return { missing, invalid };
  };

  const stepsWithMissingFields = tabs
    .map((tab: any, idx: number) => {
      const rawKey = tab.tab || `Step ${idx + 1}`;
      const key = rawKey.toLowerCase().replace(/\s+/g, "_");
      const { missing, invalid } = getStepProblems(tab, key);
      return { tab, originalIdx: idx, key, missing, invalid };
    })
    .filter(({ missing, invalid }) => missing.length > 0 || invalid.length > 0);

  // Original wording unless a filled field breaks a rule, so the message matches what is listed.
  const problemHeadline = stepsWithMissingFields.some(({ invalid }: { invalid: string[] }) => invalid.length > 0)
    ? "Please complete or correct these fields before submitting."
    : "Please complete all required fields before submitting.";

  const shouldShowErrorBox = stepsWithMissingFields.length > 0 && (!isCampus || showValidationErrors);

  const toggleSection = (key: string) => {
    setExpandedSection(expandedSection === key ? null : key);
  };

  const onSubmit = handleSubmit(async () => {
    try {
      setSubmitError(null);

      const mergedData: Record<string, unknown> = {};
      tabs.forEach((tab: any) => {
        const key = tab.tab.toLowerCase().replace(/\s+/g, "_");
        const data = stepData[key] || {};
        Object.entries(data).forEach(([fieldName, value]) => {
          let cleanValue = value === "" || value === undefined ? null : value;
          if (
            (fieldName === "custom_current_ctc" || fieldName === "custom_expected_ctc") &&
            typeof cleanValue === "string"
          ) {
            const numericStr = cleanValue.replace(/,/g, "");
            cleanValue = numericStr ? Number(numericStr) : null;
          }
          mergedData[fieldName] = cleanValue;
        });
      });

      const payload = {
        job_applicant_email: userEmail || null,
        job_opening: jobID,
        form_data: {
          ...mergedData,
        },
        status: "Open",
        isCampus: !!campusInvite,
        campus_invite: campusInvite || null,
      };

      createApplicant(payload, {
        onSuccess: () => {
          toast.success("Application submitted successfully!");
          if (onSubmitSuccess) {
            onSubmitSuccess();
          } else {
            router.push(`${applyJobPath(jobID)}/thank-you`);
          }
        },
        onError: (err: any) => {
          const errMsg = err?.message || "Submission failed. Please try again.";
          toast.error(errMsg);
          setSubmitError(errMsg);
        },
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Failed to submit. Please try again.",
      );
    }
  });

  return (
    <div className="space-y-8">
      <section>
        <h3 className="text-base font-bold text-foreground">
          Review All Details
        </h3>
        <Separator className="mt-2 mb-4" />

        {!isCampus && shouldShowErrorBox && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="text-sm font-medium text-destructive">
                {problemHeadline}
              </p>
              <div className="mt-2 flex flex-col gap-2">
                {stepsWithMissingFields.map(
                  ({ tab, originalIdx, missing, invalid }: { tab: any; originalIdx: number; missing: string[]; invalid: string[] }) => (
                    <StepProblem
                      key={tab.tab || `Step ${originalIdx + 1}`}
                      label={formatStepLabel(tab.tab) || `Step ${originalIdx + 1}`}
                      missing={missing}
                      invalid={invalid}
                      onGo={() => goToStep(originalIdx)}
                    />
                  ),
                )}
              </div>
            </div>
          </div>
        )}

        <div className="divide-y divide-border rounded-lg border border-border bg-white dark:bg-card">
          {tabs.map((tab: any, idx: number) => {
            const rawKey = tab.tab || `Step ${idx + 1}`;
            const key = rawKey.toLowerCase().replace(/\s+/g, "_");
            const isExpanded = expandedSection === key;
            const data = stepData[key];

            const summary = buildReviewSummary(
              tab.sections.flatMap((sec: any) => sec.fields),
              data,
            );

            return (
              <div key={key}>
                {/* Title and summary are separate lines on narrow screens and share the row from
                    `sm` up; the title wraps and is never pushed out by the summary (JAF-5). */}
                <button
                  type="button"
                  onClick={() => toggleSection(key)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <span data-testid="review-row-title" className="min-w-0 break-words text-[15px] font-bold text-foreground">
                      {formatStepLabel(tab.tab) || `Step ${idx + 1}`}
                    </span>
                    {summary && (
                      <span data-testid="review-row-summary" className="min-w-0 truncate text-xs text-muted-foreground sm:max-w-[60%] sm:text-right">
                        {summary}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                      isExpanded && "rotate-180",
                    )}
                  />
                </button>

                {isExpanded && (
                  <div className="border-t border-border bg-muted/20 px-4 py-3">
                    <div className="space-y-4 text-sm text-muted-foreground">
                      {tab.sections.map((s: any, sIdx: number) => (
                        <div key={sIdx}>
                          <p className="font-extrabold text-sm text-foreground uppercase tracking-wider mb-2 break-words">
                            {formatStepLabel(s.section)}
                          </p>
                          <div className="space-y-1 ml-1">
                            {s.fields.map((f: any) => {
                              const val = (data || {})[f.fieldname];
                              if (f.hidden) return null;

                              if (f.fieldtype === "Table") {
                                const items = val as Record<string, unknown>[];
                                if (!Array.isArray(items) || items.length === 0)
                                  return (
                                    <p
                                      key={f.fieldname}
                                      className="italic text-xs"
                                    >
                                      No {f.label} added
                                    </p>
                                  );
                                return (
                                  <div
                                    key={f.fieldname}
                                    className="mt-2 space-y-3"
                                  >
                                    {items.map((item, i) => (
                                      <div
                                        key={i}
                                        className="pl-3 border-l-2 border-primary/20 py-1 text-xs"
                                      >
                                        <p className="font-medium text-xs text-foreground mb-1">
                                          Item #{i + 1}
                                        </p>
                                        {f.child_fields?.map((cf: any) => {
                                          const cVal = item[cf.fieldname];
                                          if (!cVal || cf.hidden) return null;
                                          return (
                                            <p key={cf.fieldname}>
                                              <span className="font-semibold text-foreground mr-1">
                                                {cf.label}:
                                              </span>
                                              {isMonetaryField(cf) ? <AmountDisplay value={cVal} /> : String(cVal)}
                                            </p>
                                          );
                                        })}
                                      </div>
                                    ))}
                                  </div>
                                );
                              }

                              if (
                                val === undefined ||
                                val === null ||
                                val === ""
                              )
                                return null;
                              return (
                                <p key={f.fieldname} className="text-xs">
                                  <span className="font-semibold text-foreground mr-1">
                                    {f.label}:
                                  </span>
                                  {isMonetaryField(f) ? <AmountDisplay value={val} /> : formatFieldValue(f, val) || String(val)}
                                </p>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(idx)}
                      className="mt-4 text-xs text-primary underline hover:no-underline font-medium"
                    >
                      Edit this section
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="text-base font-bold text-foreground">Declaration</h3>
        <Separator className="mt-2 mb-5" />

        <div className="flex items-start gap-3 rounded-lg bg-primary/5 border border-primary/20 p-4">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm text-foreground">
            I confirm all information provided is accurate and complete. I
            understand that any false information may result in disqualification
            from the application process.
          </p>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div className="flex items-start gap-3">
            <Checkbox
              id="declaration_accepted"
              className="border-primary mt-0.5"
              checked={declarationAccepted === true}
              onCheckedChange={(checked) =>
                setValue(
                  "declaration_accepted",
                  checked === true ? true : (undefined as unknown as true),
                  { shouldValidate: true },
                )
              }
              disabled={isPending}
            />
            <Label
              htmlFor="declaration_accepted"
              className="cursor-pointer text-sm leading-relaxed text-foreground"
            >
              I have read and agree to the above declaration. I confirm that all
              information provided is accurate and complete.
            </Label>
          </div>
          {errors.declaration_accepted && (
            <p className="text-xs text-destructive">
              {errors.declaration_accepted.message}
            </p>
          )}

          {isCampus && shouldShowErrorBox && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div>
                <p className="text-sm font-medium text-destructive">
                  {problemHeadline}
                </p>
                <div className="mt-2 flex flex-col gap-2">
                  {stepsWithMissingFields.map(
                  ({ tab, originalIdx, missing, invalid }: { tab: any; originalIdx: number; missing: string[]; invalid: string[] }) => (
                    <StepProblem
                      key={tab.tab || `Step ${originalIdx + 1}`}
                      label={formatStepLabel(tab.tab) || `Step ${originalIdx + 1}`}
                      missing={missing}
                      invalid={invalid}
                      onGo={() => goToStep(originalIdx)}
                    />
                  ),
                )}
                </div>
              </div>
            </div>
          )}

          {applyBlockedMessage && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {applyBlockedMessage}
            </div>
          )}

          {submitError && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {submitError}
            </div>
          )}

          <div className="sticky bottom-0 z-10 flex items-center justify-between border-t bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <Button
              type="button"
              variant="ghost"
              onClick={onPrev}
              disabled={isPending}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Back
            </Button>
            <Button
              type="submit"
              disabled={isPending || !!applyBlockedMessage || (!isCampus && stepsWithMissingFields.length > 0)}
              onClick={(e) => {
                if (isCampus && stepsWithMissingFields.length > 0) {
                  setShowValidationErrors(true);
                  e.preventDefault();
                  toast.error("Please complete all required fields before submitting.");
                }
              }}
            >
              {isPending ? "Submitting..." : "Submit Application"}
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function StepProblem({
  label,
  missing,
  invalid,
  onGo,
}: {
  label: string;
  missing: string[];
  invalid: string[];
  onGo: () => void;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline">
      <button
        type="button"
        onClick={onGo}
        className="text-xs text-destructive underline hover:no-underline font-bold text-left"
      >
        {label}
      </button>
      <span className="text-xs text-destructive/80 font-medium break-words">
        {missing.length > 0 && <>: Missing: {missing.join(", ")}</>}
        {invalid.length > 0 && <>{missing.length > 0 ? "; " : ": "}{invalid.join("; ")}</>}
      </span>
    </div>
  );
}
