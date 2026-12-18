
"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useWatch } from "react-hook-form";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileUploadField } from "@/components/onboarding/file-upload-field";
import { SectionCard } from "@/components/onboarding/section-card";
import { DynamicFieldRenderer } from "@/components/ui/field-renderer";
import { cn } from "@/lib/utils";
import { useJobApp } from "@/lib/contexts/job-application-context";
import {
  useCreateJobApplicant,
  useRefreshDrafts,
} from "@/lib/hooks/useJobOpening";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import { JobApplicationTableField } from "./ChildTable";
import { useAuth } from "@/lib/contexts/auth-context";
import { applyJobPath } from "@/lib/careers/job-route";
import { uploadApplicationFile } from "@/lib/services/careers-upload";
import { jobApplicationService } from "@/lib/services/jobOpeningService";
import { toDraftFormData } from "@/lib/utils/draftPayload";
import {
  validateJobAppField,
} from "@/lib/validation/job-application-validation";
import { MAX_UPLOAD_MB } from "@/lib/upload-limits";

// Draft saves run one after another (see persistDraft).
let draftSaveQueue: Promise<void> = Promise.resolve();

// ─── Types ────────────────────────────────────────────────────────────────────

interface JobField {
  fieldname: string;
  label: string;
  fieldtype: string;
  options?: string;
  reqd?: number | boolean;
  is_mandatory?: number | boolean;
  read_only?: number | boolean;
  hidden?: number | boolean;
  child_doctype?: string;
  child_fields?: JobField[];
  stage_requirement?: {
    fieldname: string;
    doctype: string;
    required_stages: string[];
  };
}

interface JobSection {
  section: string;
  fields: JobField[];
}

interface JobTab {
  tab: string;
  sections: JobSection[];
}

interface JobApplicationStepProps {
  tab: JobTab;
  stepKey: string;
  currentStep: number;
  totalSteps: number;
  jobID: string;
  onNext: () => void;
  onPrev: () => void;
  methods: any;
  className?: string;
  isCampus?: boolean;
}

type OverrideComponentProps = {
  field: JobField;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
  className?: string;
};

// ─── Internal Wrappers ────────────────────────────────────────────────────────

// A value the form loaded (saved draft, account pre-fill) fires no change, so each
// field also reads its rules off its own current value: an invalid loaded value shows
// its message at once instead of a "filled" tick (JDR-3). Empty values stay quiet until
// Next Step, as before. Done here, where the field already watches only its own value,
// so a keystroke re-checks that one field, not the whole step.
function useLoadedValueError(field: JobField, value: unknown) {
  return useMemo(() => validateJobAppField(field, value)?.message, [field, value]);
}

const FieldWrapper = ({
  field,
  control,
  handleChange,
  error,
  handleFileUpload,
  fieldOverrides,
}: any) => {
  const value = useWatch({
    control,
    name: field.fieldname,
  });
  const loadedError = useLoadedValueError(field, value);

  return (
    <DynamicFieldRenderer
      field={field}
      value={value}
      onChange={handleChange}
      error={error || loadedError}
      disabled={!!field.read_only}
      onAttachChange={handleFileUpload}
      overrides={fieldOverrides}
    />
  );
};

const TableFieldWrapper = ({
  field,
  control,
  handleChange,
  error,
  handleFileUpload,
  upload,
  accept,
  helpText,
}: any) => {
  const value = useWatch({
    control,
    name: field.fieldname,
  });
  const loadedError = useLoadedValueError(field, value);
  const shownError = error || loadedError;

  return (
    <div className="md:col-span-full">
      {shownError && (
        <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3">
          <p className="text-sm font-medium text-destructive">{shownError}</p>
        </div>
      )}
      <JobApplicationTableField
        field={field}
        value={value}
        onChange={handleChange}
        onAttachChange={handleFileUpload}
        upload={upload}
        accept={accept}
        helpText={helpText}
      />
    </div>
  );
};

// ─── Component ────────────────────────────────────────────────────────────────

export function JobApplicationStep({
  tab,
  stepKey,
  currentStep,
  totalSteps,
  jobID,
  onNext,
  onPrev,
  methods,
  className,
  isCampus = false,
}: JobApplicationStepProps) {
  const { setStepData } = useJobApp();
  const { mutate: createApplicant, isPending } = useCreateJobApplicant();
  const refreshDrafts = useRefreshDrafts();
  const router = useRouter();
  const searchParams = useSearchParams();
  const campusInvite = searchParams.get("campus_invite");
  const { user } = useAuth();
  const userEmail = user?.email || user?.user_metadata?.email || "";

  // ── Keep what the candidate has entered as a Draft Job Applicant (OPS-1098) ──
  // Saved when they go to the next step and when they press Save draft. A failed save never blocks the
  // form: the candidate can carry on and submit as usual.
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const persistDraft = (values: Record<string, unknown>, announce: boolean): Promise<void> => {
    if (campusInvite || isCampus || !jobID) return Promise.resolve();
    const formData = toDraftFormData(values);
    const run = async () => {
      setIsSavingDraft(true);
      try {
        const res = await jobApplicationService.saveDraft({ job_opening: jobID, form_data: formData });
        // Home and My Jobs list drafts: let them ask again, so a new draft shows at once (OPS-1112).
        void refreshDrafts();
        if (announce) {
          toast.success(
            res?.status === "submitted" ? "You have already applied for this job." : "Draft saved.",
          );
        }
      } catch {
        toast.warning("We could not save your progress. You can carry on and submit as usual.");
      } finally {
        setIsSavingDraft(false);
      }
    };
    // One save at a time: a second save waits for the first, so two first saves cannot make two drafts.
    draftSaveQueue = draftSaveQueue.then(run, run);
    return draftSaveQueue;
  };

  // ── Use methods from props instead of local useForm ─────────────────────
  const {
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = methods;

  // Per-field manual validation errors
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isLastStep = currentStep === totalSteps - 1;


  // ── All fields in this tab ────────────────────────────────────────────────
  const allTabFields = useMemo(
    () => tab.sections.flatMap((s) => s.fields),
    [tab]
  );


  // ── Reset manual errors when step changes ───────────────────────────────
  useEffect(() => {
    setFieldErrors({});
  }, [currentStep]);



  // ── Manual required-field + pattern validation ───────────────────────────
  const validateRequiredFields = (): boolean => {
    const currentValues = watch();
    const newErrors: Record<string, string> = {};
    const allMissingStages: string[] = [];

    allTabFields.forEach((field) => {
      if (field.hidden) return;

      // Stage requirement validation for Table fields
      if (field.fieldtype === "Table" && field.stage_requirement) {
        const { fieldname: stageFieldName, required_stages } = field.stage_requirement;
        const tableRows = currentValues[field.fieldname];
        const rows = Array.isArray(tableRows) ? tableRows : [];
        const filledStages = rows
          .map((row: Record<string, unknown>) => row[stageFieldName])
          .filter(Boolean) as string[];

        const missingStages = required_stages.filter(
          (stage) => !filledStages.includes(stage)
        );

        if (missingStages.length > 0) {
          allMissingStages.push(...missingStages);
          newErrors[field.fieldname] = `Please add rows for the following required education stages: ${missingStages.join(", ")}`;
          return;
        }
      }

      // Required check
      if (field.reqd || field.is_mandatory) {
        const val = currentValues[field.fieldname];
        const isEmpty =
          val === undefined ||
          val === null ||
          val === "" ||
          (Array.isArray(val) && val.length === 0);

        if (isEmpty) {
          newErrors[field.fieldname] = `${field.label} is required`;
          return; // skip pattern check for empty required fields
        }
      }

      // Pattern validation (phone, etc.)
      const patternError = validateJobAppField(field, currentValues[field.fieldname]);
      if (patternError) {
        newErrors[field.fieldname] = patternError.message;
      }
    });

    setFieldErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const hasRequired = allTabFields.some(
        (f) =>
          !f.hidden &&
          (f.reqd || f.is_mandatory) &&
          (() => {
            const v = currentValues[f.fieldname];
            return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
          })()
      );
      if (allMissingStages.length > 0) {
        const uniqueMissing = Array.from(new Set(allMissingStages));
        toast.warning(`Please fill the required education stages: ${uniqueMissing.join(", ")}`);
      } else if (hasRequired) {
        toast.warning("Please fill all required fields before proceeding.");
      } else {
        toast.warning("Please fix the validation errors before proceeding.");
      }
      return false;
    }

    return true;
  };

  // ── Clear a single field error on change (and re-validate pattern) ───────
  const clearFieldError = (fieldname: string, newValue?: unknown) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[fieldname];

      // Run pattern validation on the new value if provided
      if (newValue !== undefined) {
        const field = allTabFields.find((f) => f.fieldname === fieldname);
        if (field) {
          const patternError = validateJobAppField(field, newValue);
          if (patternError) {
            next[fieldname] = patternError.message;
          }
        }
      }

      return next;
    });
  };

  const handleFileUpload =
    (fieldname: string) => (url: string | null) => {
      setValue(fieldname, url ?? "", { shouldValidate: false });
      clearFieldError(fieldname);
    };


  const buildSubmitPayload = (data: Record<string, unknown>, status: string) => {
    const formData: Record<string, unknown> = {};

    Object.entries(data).forEach(([key, value]) => {
      let cleanValue = value === "" || value === undefined ? null : value;
      if (
        (key === "custom_current_ctc" || key === "custom_expected_ctc") &&
        typeof cleanValue === "string"
      ) {
        const numericStr = cleanValue.replace(/,/g, "");
        cleanValue = numericStr ? Number(numericStr) : null;
      }
      formData[key] = cleanValue;
    });

    return {
      job_applicant_email: userEmail || null,
      job_opening: jobID,
      form_data: {
        ...formData,
      },
      status,
      isCampus: !!campusInvite,
      campus_invite: campusInvite || null,
    };
  };

  // ── FINAL SUBMIT (untouched) ──────────────────────────────────────────────

  const onSubmit = handleSubmit((data: Record<string, any>) => {
    // Optionally update context, but the form data itself is already centralized
    setStepData(stepKey, data);

    if (!validateRequiredFields()) return;

    if (isLastStep) {
      const submitPayload = buildSubmitPayload(data, "Open");
      createApplicant(submitPayload as any, {
        onSuccess: () => {
          toast.success("Application submitted successfully!");
          reset({});
          router.push(`${applyJobPath(jobID)}/thank-you`);
        },
        onError: (err: unknown) => {
          // The server's reason (e.g. an apply restriction) when it gave one (JAF-9).
          const message = err instanceof Error && err.message ? err.message : "Submission failed. Please try again.";
          toast.error(message);
        },
      });
      return;
    }

    void persistDraft({ ...methods.getValues(), ...data }, false);
    onNext();
  });

  // ── Field overrides ───────────────────────────────────────────────────────

  // The careers form uploads through its own session-scoped method; Frappe's generic upload_file is not
  // reachable from the portal. Campus invites keep the shared uploader.
  const careersUpload = (fieldname: string) =>
    isCampus ? undefined : (file: File) => uploadApplicationFile(file, fieldname, jobID);
  // The same upload for an Attach column of a table (e.g. Previous Work Experience): the column's
  // fieldname is what the server checks against the form's table columns.
  const careersTableUpload = isCampus
    ? undefined
    : (file: File, fieldname: string) => uploadApplicationFile(file, fieldname, jobID);

  // What the careers upload method accepts (cn-recruitment, OPS-1018); the file picker offers only these.
  const careersAccept = isCampus ? undefined : ".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg";
  const careersHelp = isCampus ? undefined : `PDF, DOC, DOCX, TXT, PNG or JPG (max. ${MAX_UPLOAD_MB} MB)`;

  const fieldOverrides = {
    Attach: {
      component: ({
        field,
        value,
        error,
        disabled,
        className,
      }: OverrideComponentProps) => (
        <FileUploadField
          label={field.label}
          required={!!(field.is_mandatory || field.reqd)}
          helpText={
            field.fieldname === "custom_bank_statement_attachment"
              ? `Upload proof with visible account number and IFSC code (max. ${MAX_UPLOAD_MB} MB)`
              : field.fieldname === "custom_communication_address_proof"
              ? `Proof can be anything including lease agreement, electricity bill, etc. (max. ${MAX_UPLOAD_MB} MB)`
              : careersHelp
          }
          value={value as string}
          onChange={handleFileUpload(field.fieldname)}
          upload={careersUpload(field.fieldname)}
          accept={careersAccept}
          disabled={disabled || !!field.read_only}
          error={error}
          className={className}
        />
      ),
    },
    "Attach Image": {
      component: ({
        field,
        value,
        error,
        disabled,
        className,
      }: OverrideComponentProps) => (
        <FileUploadField
          label={field.label}
          required={!!(field.is_mandatory || field.reqd)}
          helpText={
            field.fieldname === "custom_bank_statement_attachment"
              ? `Upload proof with visible account number and IFSC code (max. ${MAX_UPLOAD_MB} MB)`
              : field.fieldname === "custom_communication_address_proof"
              ? `Proof can be anything including lease agreement, electricity bill, etc. (max. ${MAX_UPLOAD_MB} MB)`
              : careersHelp
          }
          value={value as string}
          onChange={handleFileUpload(field.fieldname)}
          upload={careersUpload(field.fieldname)}
          accept={careersAccept}
          disabled={disabled || !!field.read_only}
          error={error}
          className={className}
        />
      ),
    },
    Table: {
      component: (props: OverrideComponentProps) => (
        <JobApplicationTableField
          field={props.field}
          value={props.value}
          onChange={props.onChange}
          onAttachChange={handleFileUpload}
          upload={careersTableUpload}
          accept={careersAccept}
          helpText={careersHelp}
        />
      ),
    },
  };

  // ── Render individual field ───────────────────────────────────────────────

  const renderField = (field: JobField) => {
    if (field.hidden) return null;

    const handleChange = (val: unknown) => {
      setValue(field.fieldname, val, { shouldValidate: false });
      clearFieldError(field.fieldname, val);
    };

    const error =
      (errors[field.fieldname]?.message as string) ||
      fieldErrors[field.fieldname];

    if (field.fieldtype === "Table") {
      return (
        <TableFieldWrapper
          key={field.fieldname}
          field={field}
          control={methods.control}
          handleChange={handleChange}
          error={error}
          handleFileUpload={handleFileUpload}
          upload={careersTableUpload}
          accept={careersAccept}
          helpText={careersHelp}
        />
      );
    }

    return (
      <FieldWrapper
        key={field.fieldname}
        field={field}
        control={methods.control}
        handleChange={handleChange}
        error={error}
        handleFileUpload={handleFileUpload}
        fieldOverrides={fieldOverrides}
      />
    );
  };

  // ── JSX ───────────────────────────────────────────────────────────────────

  return (
    <form onSubmit={onSubmit} className={cn("space-y-8", className)}>
      {tab.sections.map((section, idx) => (
        <React.Fragment key={idx}>
          <SectionCard
            title={section.section === tab.tab ? undefined : section.section}
          >
            <div
              className={cn(
                "grid grid-cols-1 gap-x-4 gap-y-5",
                section.section === "Basic Details"
                  ? "md:grid-cols-3"
                  : "md:grid-cols-2"
              )}
            >
              {section.fields.map((field) => renderField(field))}
            </div>
          </SectionCard>
        </React.Fragment>
      ))}

      <div className="sticky bottom-0 z-10 flex items-center justify-between border-t bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <Button
          type="button"
          variant="outline"
          onClick={onPrev}
          disabled={
            currentStep === 0 ||
            isPending
          }
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Previous
        </Button>

        <div className="flex items-center gap-2">
          {!isCampus && !campusInvite && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void persistDraft(methods.getValues(), true)}
              disabled={isPending || isSavingDraft}
            >
              Save draft
            </Button>
          )}
          <Button type="submit" disabled={isPending}>
            {isLastStep ? "Submit Application" : "Next Step"}
            {!isLastStep && <ChevronRight className="ml-1 h-4 w-4" />}
          </Button>
        </div>
      </div>
    </form>
  );
}