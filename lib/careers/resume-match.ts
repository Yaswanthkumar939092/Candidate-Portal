import { matchesOpeningSearch } from "@/lib/careers/openings";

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
  /** Skills the server found in the resume for this job (`match.matched_skills`), for highlighting. */
  matchedSkills?: string[];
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

/** Location and skills chosen on Open Jobs; same shape the unranked list sends (PWHR-3057). */
export interface ResumeMatchFilters {
  country?: string;
  state?: string;
  city?: string;
  skills?: string[];
}

export interface ResumeMatchRow {
  name: string;
  job_title: string | null;
  designation: string | null;
  department: string | null;
  location: string | null;
  employment_type: string | null;
  company: string | null;
  opening_code?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  /** Skills the opening lists and those found in its description (PWHR-3057). */
  skills?: string[];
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
    skills: row.skills?.length ? row.skills : [...row.match.matched_skills, ...row.match.missing_skills],
    matchPercentage: row.match.percentage,
    matchShown: row.match.show,
    matchedSkills: row.match.matched_skills ?? [],
    description: "",
    status: "Open",
    applied: row.applied,
    saved: false,
  };
}

export type MatchTier = "high" | "medium" | "low";

/** Colour band of a match percentage on the ranked rows (RM-11). */
export function matchTier(percentage: number): MatchTier {
  if (percentage >= 50) return "high";
  if (percentage >= 25) return "medium";
  return "low";
}

/**
 * The job marked "Best match" (RM-12): the server's first-ranked opening, when its percentage
 * is shown and above 0. Taken from the whole ranking, so a search never passes the mark on.
 */
export function bestMatchId(rows: ResumeMatchRow[]): string | null {
  const top = rows[0];
  return top && top.match.show && top.match.percentage > 0 ? top.name : null;
}

/** True when `skill` is one the server matched in the resume (RM-13); case and spaces ignored. */
export function isMatchedSkill(skill: string, matched: string[] | undefined): boolean {
  const wanted = skill.trim().toLowerCase();
  return (matched ?? []).some((have) => have.trim().toLowerCase() === wanted);
}

/** Search, location and skills applied together to a match result. The match order is kept. */
export function filterMatchRows(
  rows: ResumeMatchRow[],
  query: string,
  filters: ResumeMatchFilters = {},
): ResumeMatchRow[] {
  const wanted = (filters.skills ?? []).map((skill) => skill.toLowerCase());
  const chosen = (have: string | null | undefined, want?: string) =>
    !want || (have ?? "").trim().toLowerCase() === want.trim().toLowerCase();
  return rows.filter((row) => {
    if (!chosen(row.country, filters.country) || !chosen(row.state, filters.state) || !chosen(row.city, filters.city)) {
      return false;
    }
    if (wanted.length) {
      const have = new Set((row.skills ?? []).map((skill) => skill.toLowerCase()));
      if (!wanted.some((skill) => have.has(skill))) return false;
    }
    return matchesOpeningSearch(
      {
        id: row.name,
        openingCode: row.opening_code,
        title: row.job_title,
        designation: row.designation,
        department: row.department,
        company: row.company,
        location: row.location,
        country: row.country,
        state: row.state,
        city: row.city,
        employmentType: row.employment_type,
        skills: [...(row.skills ?? []), ...row.match.matched_skills, ...row.match.missing_skills],
      },
      query,
    );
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
