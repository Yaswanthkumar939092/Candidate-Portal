import { describe, expect, it } from "vitest";
import {
  acceptAttribute,
  bestMatchId,
  filterMatchRows,
  isMatchedSkill,
  matchRowToJob,
  matchTier,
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

  it("prefers the opening's skills list when present and falls back to match skills when empty", () => {
    expect(matchRowToJob(row({ skills: ["Django", "SQL"] })).skills).toEqual(["Django", "SQL"]);
    expect(matchRowToJob(row({ skills: [] })).skills).toEqual(["Python", "Go"]);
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

  it("requires the chosen country, state and city together, and keeps the match order", () => {
    const located = [
      row({ name: "A", country: "India", state: "Maharashtra", city: "Pune" }),
      row({ name: "B", country: "India", state: "Maharashtra", city: "Mumbai" }),
      row({ name: "C", country: "Oman", state: "Muscat", city: "Muscat" }),
    ];
    expect(filterMatchRows(located, "", { country: "India", state: "Maharashtra", city: "Pune" }).map((r) => r.name)).toEqual(["A"]);
  });

  it("keeps a ranked row that has any chosen skill, and drops one that has none", () => {
    const skilled = [row({ name: "A", skills: ["Python", "Django"] }), row({ name: "B", skills: ["Excel"] })];
    expect(filterMatchRows(skilled, "", { skills: ["Django", "SQL"] }).map((r) => r.name)).toEqual(["A"]);
  });

  it("applies search, location and skills together, and clearing one leaves the others", () => {
    const mixed = [
      row({ name: "A", job_title: "Backend Engineer", country: "India", city: "Pune", skills: ["Python"] }),
      row({ name: "B", job_title: "Backend Engineer", country: "India", city: "Delhi", skills: ["Python"] }),
      row({ name: "C", job_title: "Sales Lead", country: "India", city: "Pune", skills: ["Python"] }),
      row({ name: "D", job_title: "Backend Engineer", country: "India", city: "Pune", skills: ["Excel"] }),
    ];
    const filters = { country: "India", city: "Pune", skills: ["Python"] };
    expect(filterMatchRows(mixed, "backend", filters).map((r) => r.name)).toEqual(["A"]);
    expect(filterMatchRows(mixed, "", filters).map((r) => r.name)).toEqual(["A", "C"]);
    expect(filterMatchRows(mixed, "backend", { country: "India", skills: ["Python"] }).map((r) => r.name)).toEqual(["A", "B"]);
    expect(filterMatchRows(mixed, "backend", { country: "India", city: "Pune" }).map((r) => r.name)).toEqual(["A", "D"]);
  });

  it("matches country, state, city, company, opening id and code in ranked free-text search", () => {
    const located = [
      row({
        name: "HR-OPN-42",
        opening_code: "BE-42",
        job_title: "Platform Engineer",
        company: "Acme Corp",
        location: null,
        country: "PWHR3057 Landia",
        state: "PWHR3057 North",
        city: "PWHR3057 Alpha",
        skills: ["PWHR3057Zig"],
      }),
      row({
        name: "HR-OPN-43",
        opening_code: "FE-43",
        job_title: "Frontend Engineer",
        company: "Other Co",
        location: null,
        country: "PWHR3057 Landia",
        state: "PWHR3057 South",
        city: "PWHR3057 Beta",
        skills: ["PWHR3057Nim"],
      }),
    ];
    expect(filterMatchRows(located, "landia").map((r) => r.name)).toEqual(["HR-OPN-42", "HR-OPN-43"]);
    expect(filterMatchRows(located, "landia zig").map((r) => r.name)).toEqual(["HR-OPN-42"]);
    expect(filterMatchRows(located, "north alpha").map((r) => r.name)).toEqual(["HR-OPN-42"]);
    expect(filterMatchRows(located, "acme").map((r) => r.name)).toEqual(["HR-OPN-42"]);
    expect(filterMatchRows(located, "be-42").map((r) => r.name)).toEqual(["HR-OPN-42"]);
    expect(filterMatchRows(located, "hr-opn-43").map((r) => r.name)).toEqual(["HR-OPN-43"]);
    expect(filterMatchRows(located, "alpha nim")).toEqual([]);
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
    expect(resumeFileProblem(new File([new Uint8Array(1024 * 1024 + 1)], "cv.pdf"), config)).toBe("This file is larger than 1 MB. Please upload a smaller file.");
  });
});

describe("match rows (RM-11..RM-13)", () => {
  it("colours a percentage by tier: 50 and above high, 25 to 49 medium, under 25 low", () => {
    expect([100, 50, 49, 25, 24, 0].map(matchTier)).toEqual(["high", "high", "medium", "medium", "low", "low"]);
  });

  it("names the server's first-ranked job as the best match when its percentage is shown and above 0", () => {
    const rows = [row({ name: "A" }), row({ name: "B" })];
    expect(bestMatchId(rows)).toBe("A");
  });

  it("names no best match when the top job scored 0, is withheld, or there are no jobs", () => {
    const zero = row({ name: "A", match: { percentage: 0, scored: false, show: true, matched_skills: [], missing_skills: [] } });
    const hidden = row({ name: "A", match: { percentage: 5, scored: true, show: false, matched_skills: [], missing_skills: [] } });
    expect(bestMatchId([zero, row({ name: "B" })])).toBeNull();
    expect(bestMatchId([hidden])).toBeNull();
    expect(bestMatchId([])).toBeNull();
  });

  it("carries the server's matched skills onto the job and compares them without regard to case", () => {
    const job = matchRowToJob(row({ skills: ["python", "Go"] }));
    expect(job.matchedSkills).toEqual(["Python"]);
    expect(isMatchedSkill("python", job.matchedSkills)).toBe(true);
    expect(isMatchedSkill(" PYTHON ", job.matchedSkills)).toBe(true);
    expect(isMatchedSkill("Go", job.matchedSkills)).toBe(false);
    expect(isMatchedSkill("Go", undefined)).toBe(false);
  });
});
