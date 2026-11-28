"use client";

import { useState } from "react";
import { Briefcase, Building2, MapPin, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useJobOpening } from "@/lib/hooks/useJobOpening";
import { useDebounce } from "@/lib/hooks/useDebounce";

interface ChooseJobDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the Job Opening id the candidate picked. */
  onChoose: (jobOpening: string) => void;
  email?: string;
}

/**
 * A draft application made from an email has no Job Opening. Before the candidate resumes it, they pick
 * the opening it is for (OPS-1098); the apply page of that opening then completes the same draft.
 */
export function ChooseJobDialog({ open, onOpenChange, onChoose, email }: ChooseJobDialogProps) {
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 300);
  const { data, isLoading } = useJobOpening({
    page: 1,
    limit: 50,
    searchTerm: debounced || undefined,
    email,
    enabled: open,
  });
  const openings = (data?.openings ?? []) as unknown as Array<Record<string, any>>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Which job are you applying for?</DialogTitle>
          <DialogDescription>
            Your application was started from your email. Choose the job it is for, then complete your profile.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by job title, location, department..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search jobs"
          />
        </div>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto" role="listbox" aria-label="Open jobs">
          {isLoading && <p className="py-6 text-center text-sm text-muted-foreground">Loading jobs...</p>}
          {!isLoading && openings.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">No open jobs match your search.</p>
          )}
          {openings.map((job) => (
            <button
              key={String(job.name)}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => onChoose(String(job.name))}
              className="w-full rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <span className="block text-sm font-semibold text-foreground">{job.job_title || job.designation || job.name}</span>
              <span className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                {job.designation && job.designation !== job.job_title && (
                  <span className="inline-flex items-center gap-1"><Briefcase className="h-3 w-3" />{job.designation}</span>
                )}
                {job.location && (
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{job.location}</span>
                )}
                {job.company && (
                  <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" />{job.company}</span>
                )}
                {job.employment_type && <span>{job.employment_type}</span>}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}