"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useSubmitPoolResume, useUnassignedPoolConfig } from "@/lib/hooks/useUnassignedPool";
import { uploadLimitMb, uploadSizeError } from "@/lib/upload-limits";

/**
 * Page 3, "Couldn't find a relevant job" (helpdesk 4490, PWHR-3059). The candidate accepts the consent notice
 * and drops a resume without applying to a job; the backend saves it as a candidate profile in the
 * Unassigned Candidate Pool. Every limit and the notice text come from Recruitment Settings.
 */
export default function NoRelevantJobPage() {
  const { data: config, isLoading, isError } = useUnassignedPoolConfig();
  const submit = useSubmitPoolResume();
  const inputRef = useRef<HTMLInputElement>(null);
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (isLoading) return <Skeleton className="mx-auto mt-8 h-64 w-full max-w-2xl" />;
  if (isError || !config?.enabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <EmptyState title="Page not available" description="This page is not available right now." />
      </div>
    );
  }

  const types = config.allowed_types.map((t) => t.toUpperCase()).join(", ");

  const choose = (picked: File | undefined) => {
    if (!picked) return;
    setError(null);
    const extension = picked.name.split(".").pop()?.toLowerCase() ?? "";
    if (!config.allowed_types.includes(extension)) {
      setFile(null);
      setError(`Upload a ${types} file.`);
      return;
    }
    const tooLarge = uploadSizeError(picked, config.max_file_mb);
    if (tooLarge) {
      setFile(null);
      setError(tooLarge);
      return;
    }
    setFile(picked);
  };

  const send = () => {
    if (!file || !consent) return;
    setError(null);
    submit.mutate(
      { file, consent },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setError(e instanceof Error ? e.message : "Upload failed. Please try again."),
      },
    );
  };

  if (done) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <Card className="rounded-2xl">
          <CardContent className="space-y-3 px-6 py-8 text-center">
            <CheckCircle2 className="mx-auto size-10 text-primary" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-foreground">Thank you, we have your resume</h1>
            <p className="text-sm text-muted-foreground">
              Recruiters will contact you when an opening matches your profile.
            </p>
            <Button asChild variant="outline">
              <Link href="/open-jobs">Back to Open Jobs</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Couldn&apos;t find a relevant job?</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Share your resume without applying to a job. Recruiters can contact you and consider you for future openings.
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="space-y-5 px-5 py-5">
          <div className="flex items-start gap-3">
            <Checkbox
              id="pool-consent"
              checked={consent}
              onCheckedChange={(v) => setConsent(v === true)}
              className="mt-0.5"
            />
            <label htmlFor="pool-consent" className="text-sm text-foreground">
              {config.consent_notice}
            </label>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept={config.allowed_types.map((t) => `.${t}`).join(",")}
            className="hidden"
            data-testid="pool-resume-input"
            onChange={(e) => choose(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              choose(e.dataTransfer.files[0]);
            }}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors hover:bg-accent ${
              dragging ? "border-primary bg-accent" : ""
            }`}
          >
            <Upload className="size-6 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium text-foreground">
              {file ? file.name : "Drop your resume here or click to browse"}
            </span>
            <span className="text-xs text-muted-foreground">
              {types}, up to {uploadLimitMb(config.max_file_mb)} MB.
            </span>
          </button>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button onClick={send} disabled={!file || !consent || submit.isPending} className="w-full sm:w-auto">
            {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
            Submit resume
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
