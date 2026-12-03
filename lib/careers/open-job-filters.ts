import type { OpenJobFilters } from "@/types/job";

/** Choosing a higher level clears the levels below it, so a City never outlives its State (PWHR-3057). */
export function applyLocationChange(
  current: OpenJobFilters,
  level: "country" | "state" | "city",
  value: string,
): OpenJobFilters {
  const next: OpenJobFilters = { ...current };
  if (level === "country") {
    next.country = value || undefined;
    next.state = undefined;
    next.city = undefined;
  } else if (level === "state") {
    next.state = value || undefined;
    next.city = undefined;
  } else {
    next.city = value || undefined;
  }
  return next;
}

/** Adds the skill when it is not selected, removes it when it is. Order of choosing is kept. */
export function toggleSkill(current: OpenJobFilters, skill: string): OpenJobFilters {
  const have = current.skills ?? [];
  const skills = have.includes(skill) ? have.filter((s) => s !== skill) : [...have, skill];
  return { ...current, skills: skills.length ? skills : undefined };
}

export function hasActiveFilters(f: OpenJobFilters): boolean {
  return Boolean(f.country || f.state || f.city || f.skills?.length);
}
