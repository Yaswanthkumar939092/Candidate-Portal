"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { acceptAttribute, resumeFileProblem, type ResumeMatchConfig } from "@/lib/careers/resume-match";
import { uploadLimitMb } from "@/lib/upload-limits";

interface ResumeMatchPanelProps {
  config: ResumeMatchConfig;
  /** The resume now being matched (or already matched). */
  file: File | null;
  /** True while the server reads the resume and scores the jobs. */
  matching: boolean;
  /** True once the list on screen is ranked by this resume. */
  matched: boolean;
  /** Message from the last attempt that failed. */
  error: string | null;
  /** Parser fields that could not be read from the resume, for a hint under the summary. */
  missing: string[];
  onFile: (file: File) => void;
  onClear: () => void;
}

/** Resume drop on Open Jobs. Dropping a resume ranks the jobs below by match percentage. */
export function ResumeMatchPanel({ config, file, matching, matched, error, missing, onFile, onClear }: ResumeMatchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (picked: File | undefined) => {
    if (!picked || matching) return;
    const issue = resumeFileProblem(picked, config);
    setProblem(issue);
    if (!issue) onFile(picked);
  };

  if (matched && file) {
    return (
      <section
        aria-label="Resume match"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-primary bg-card px-5 py-4"
      >
        <div className="flex min-w-[14rem] flex-1 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
            <FileText className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{file.name}</p>
            <p className="text-xs text-muted-foreground">Jobs are ranked by how well your resume matches.</p>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          <X className="mr-1 size-4" aria-hidden="true" />
          Clear resume
        </Button>
        {missing.length > 0 && (
          <p className="w-full text-xs text-muted-foreground">
            We could not read your {missing.join(", ")} from the resume, so the match may be lower than it should be.
          </p>
        )}
      </section>
    );
  }

  const shown = problem ?? error;
  return (
    <section aria-label="Resume match">
      <input
        ref={inputRef}
        type="file"
        accept={acceptAttribute(config.accepted_extensions)}
        className="hidden"
        data-testid="match-resume-input"
        onChange={(e) => {
          submit(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={matching}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          submit(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-6 py-6 text-center transition-colors hover:bg-accent",
          dragging && "border-primary bg-accent",
        )}
      >
        {matching ? (
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <Upload className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="text-sm font-medium text-foreground">
          {matching ? "Reading your resume…" : "Drop your resume here to see how well you match each job"}
        </span>
        <span className="text-xs text-muted-foreground">
          {(config.accepted_extensions ?? []).map((e) => e.toUpperCase()).join(", ")}
          {`, up to ${uploadLimitMb(config.max_mb)} MB.`} Your resume is not saved unless you apply.
        </span>
      </button>
      {shown && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {shown}
        </p>
      )}
    </section>
  );
}
