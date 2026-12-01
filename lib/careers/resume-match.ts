/**
 * Resume-to-job match on Open Jobs (PWHR-3056). The server parses the resume and scores
 * every published opening (cn-recruitment docs/resume-job-match.md); this module only
 * shapes the answer for the job cards. Order is the server's: best match first, ties in the
 * careers list order. Nothing here re-sorts.
 */

export interface MatchedJob {
  upper_range?: number | null;
  lower_range?: number | null;
  custom_qualifications?: string[];
  id: string;
  title: string;
  company: string;
  location: string;
  experience: string;
  salary: string;
  type: string;
  skills: string[];
  matchPercentage: number;
  /** True when the percentage is to be printed (the server withholds ones under the minimum). */
  matchShown?: boolean;
  description: string;
  status: string;
  applied?: boolean;
  saved?: boolean;
}

export interface ResumeMatchConfig {
  enabled: boolean;
  accepted_extensions?: string[];
  max_mb?: number;
  min_percent?: number;
}

export interface ResumeMatchRow {
  name: string;
  job_title: string | null;
  designation: string | null;
  department: string | null;
  location: string | null;
  employment_type: string | null;
  company: string | null;
  applied?: boolean;
  match: {
    percentage: number;
    scored: boolean;
    show: boolean;
    matched_skills: string[];
    missing_skills: string[];
  };
}

export interface ResumeMatchResult {
  openings: ResumeMatchRow[];
  /** Parser fields that came back empty (name, email, mobile, skills, education, experience). */
  missing: string[];
  total: number;
}

export function matchRowToJob(row: ResumeMatchRow): MatchedJob {
  return {
    id: row.name,
    title: row.job_title || row.designation || row.name,
    company: row.company ?? "",
    location: row.location || "Not specified",
    experience: "",
    salary: "",
    type: row.employment_type || "full-time",
    skills: [...row.match.matched_skills, ...row.match.missing_skills],
    matchPercentage: row.match.percentage,
    matchShown: row.match.show,
    description: "",
    status: "Open",
    applied: row.applied,
    saved: false,
  };
}

/** Search box text applied to a match result; the match order is kept. */
export function filterMatchRows(rows: ResumeMatchRow[], query: string): ResumeMatchRow[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return rows;
  return rows.filter((row) => {
    const haystack = [row.job_title, row.designation, row.department, row.location, row.company, row.employment_type, ...row.match.matched_skills, ...row.match.missing_skills]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/** The `accept` attribute value for the resume input, from the server's allowed extensions. */
export function acceptAttribute(extensions: string[] | undefined): string {
  return (extensions ?? []).map((e) => `.${e.replace(/^\./, "")}`).join(",");
}

/** Client-side pre-check; the server checks again. Returns a message, or null when the file is fine. */
export function resumeFileProblem(file: File, config: ResumeMatchConfig): string | null {
  const allowed = (config.accepted_extensions ?? []).map((e) => e.toLowerCase().replace(/^\./, ""));
  const extension = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  if (allowed.length && !allowed.includes(extension)) {
    return `Upload a ${allowed.map((e) => e.toUpperCase()).join(", ")} file.`;
  }
  if (!file.size) return "That file is empty.";
  if (config.max_mb && file.size > config.max_mb * 1024 * 1024) return `The resume must be under ${config.max_mb} MB.`;
  return null;
}
