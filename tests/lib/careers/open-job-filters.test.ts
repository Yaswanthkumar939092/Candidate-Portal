import { describe, expect, it } from "vitest";
import { applyLocationChange, hasActiveFilters, toggleSkill } from "@/lib/careers/open-job-filters";

describe("applyLocationChange", () => {
  const full = { country: "India", state: "Maharashtra", city: "Pune", skills: ["Python"] };

  // OJF-3 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("changing the country clears state and city", () => {
    expect(applyLocationChange(full, "country", "Oman")).toEqual({
      country: "Oman", state: undefined, city: undefined, skills: ["Python"],
    });
  });

  // OJF-3 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("changing the state clears the city and keeps the country", () => {
    expect(applyLocationChange(full, "state", "Karnataka")).toEqual({
      country: "India", state: "Karnataka", city: undefined, skills: ["Python"],
    });
  });

  it("choosing a city changes nothing above it, and an empty choice clears the level", () => {
    expect(applyLocationChange(full, "city", "Mumbai")).toMatchObject({ country: "India", state: "Maharashtra", city: "Mumbai" });
    expect(applyLocationChange(full, "country", "")).toMatchObject({ country: undefined, state: undefined, city: undefined });
  });
});

describe("toggleSkill", () => {
  // OJF-5 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("selects several skills in the order chosen and removes one on a second click", () => {
    let f = toggleSkill({}, "Python");
    f = toggleSkill(f, "SQL");
    expect(f.skills).toEqual(["Python", "SQL"]);
    f = toggleSkill(f, "Python");
    expect(f.skills).toEqual(["SQL"]);
    expect(toggleSkill(f, "SQL").skills).toBeUndefined();
  });

  it("keeps the location when a skill is toggled", () => {
    expect(toggleSkill({ country: "India" }, "Python")).toEqual({ country: "India", skills: ["Python"] });
  });
});

describe("hasActiveFilters", () => {
  it("is false for none and true for any one", () => {
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ skills: [] })).toBe(false);
    expect(hasActiveFilters({ city: "Pune" })).toBe(true);
    expect(hasActiveFilters({ skills: ["Go"] })).toBe(true);
  });
});
