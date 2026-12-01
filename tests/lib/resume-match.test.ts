import { describe, expect, it } from "vitest";
import {
  acceptAttribute,
  filterMatchRows,
  matchRowToJob,
  resumeFileProblem,
  type ResumeMatchRow,
} from "@/lib/careers/resume-match";

const row = (over: Partial<ResumeMatchRow> = {}): ResumeMatchRow => ({
  name: "HR-OPN-1",
  job_title: "Backend Engineer",
  designation: "Engineer",
  department: "Technology",
  location: "Pune",
  employment_type: "Full-time",
  company: "Test Corp",
  match: { percentage: 72, scored: true, show: true, matched_skills: ["Python"], missing_skills: ["Go"] },
  ...over,
});

describe("matchRowToJob", () => {
  it("carries the match percentage, whether to show it, and the opening's skills", () => {
    const job = matchRowToJob(row());
    expect(job).toMatchObject({ id: "HR-OPN-1", title: "Backend Engineer", matchPercentage: 72, matchShown: true });
    expect(job.skills).toEqual(["Python", "Go"]);
  });

  it("falls back to the designation, then the id, for a missing title", () => {
    expect(matchRowToJob(row({ job_title: null })).title).toBe("Engineer");
    expect(matchRowToJob(row({ job_title: null, designation: null })).title).toBe("HR-OPN-1");
  });
});

describe("filterMatchRows", () => {
  const rows = [row({ name: "A", job_title: "Backend Engineer" }), row({ name: "B", job_title: "Sales Lead", location: "Delhi" })];

  it("keeps every row, in order, for an empty query", () => {
    expect(filterMatchRows(rows, "  ").map((r) => r.name)).toEqual(["A", "B"]);
  });

  it("requires every word to match title, location, department or skills, and keeps the order", () => {
    expect(filterMatchRows(rows, "pune engineer").map((r) => r.name)).toEqual(["A"]);
    expect(filterMatchRows(rows, "delhi").map((r) => r.name)).toEqual(["B"]);
    expect(filterMatchRows(rows, "python").map((r) => r.name)).toEqual(["A", "B"]);
    expect(filterMatchRows(rows, "nothing like this")).toEqual([]);
  });
});

describe("resume file checks", () => {
  const config = { enabled: true, accepted_extensions: ["pdf", "docx"], max_mb: 1 };

  it("builds the accept attribute from the allowed extensions", () => {
    expect(acceptAttribute(["pdf", ".docx"])).toBe(".pdf,.docx");
    expect(acceptAttribute(undefined)).toBe("");
  });

  it("accepts an allowed file within the size cap", () => {
    expect(resumeFileProblem(new File(["x"], "CV.PDF"), config)).toBeNull();
  });

  it("rejects a wrong type, an empty file and an oversized file", () => {
    expect(resumeFileProblem(new File(["x"], "cv.exe"), config)).toBe("Upload a PDF, DOCX file.");
    expect(resumeFileProblem(new File([], "cv.pdf"), config)).toBe("That file is empty.");
    expect(resumeFileProblem(new File([new Uint8Array(1024 * 1024 + 1)], "cv.pdf"), config)).toBe("The resume must be under 1 MB.");
  });
});
