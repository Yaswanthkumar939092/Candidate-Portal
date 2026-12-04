"use client";

import { useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { applyLocationChange, hasActiveFilters, toggleSkill } from "@/lib/careers/open-job-filters";
import type { OpenJobFilterOptions, OpenJobFilters } from "@/types/job";

const selectClass =
  "border-input bg-background h-9 w-full min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50";

function LocationSelect({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  value?: string;
  options: string[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  // A chosen value stays visible even while its list is still loading.
  const shown = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <select
      aria-label={label}
      className={selectClass}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{placeholder}</option>
      {shown.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

/**
 * Location (Country -> State -> City) and Role / Skills filters for the Open Jobs list (PWHR-3057).
 * Every choice comes from the server (`get_open_job_filters`); a filter the site switched off is not drawn.
 */
export function OpenJobsFilters({
  options,
  value,
  onChange,
}: {
  options: OpenJobFilterOptions | undefined;
  value: OpenJobFilters;
  onChange: (next: OpenJobFilters) => void;
}) {
  const [skillsOpen, setSkillsOpen] = useState(false);
  if (!options || (!options.location_enabled && !options.skills_enabled)) return null;

  const selected = value.skills ?? [];
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start" data-testid="open-jobs-filters">
      {options.location_enabled && (
        <>
          <div className="sm:w-48">
            <LocationSelect
              label="Country"
              value={value.country}
              options={options.countries}
              placeholder="All countries"
              onChange={(v) => onChange(applyLocationChange(value, "country", v))}
            />
          </div>
          <div className="sm:w-48">
            <LocationSelect
              label="State"
              value={value.state}
              options={options.states}
              placeholder="All states"
              disabled={!value.country}
              onChange={(v) => onChange(applyLocationChange(value, "state", v))}
            />
          </div>
          <div className="sm:w-48">
            <LocationSelect
              label="City"
              value={value.city}
              options={options.cities}
              placeholder="All cities"
              disabled={!value.state}
              onChange={(v) => onChange(applyLocationChange(value, "city", v))}
            />
          </div>
        </>
      )}

      {options.skills_enabled && (
        <div className="relative sm:w-56">
          <Button
            type="button"
            variant="outline"
            className="h-9 w-full justify-between font-normal"
            aria-expanded={skillsOpen}
            aria-haspopup="listbox"
            onClick={() => setSkillsOpen((o) => !o)}
          >
            <span className="truncate">
              {selected.length ? `Role / Skills (${selected.length})` : "Role / Skills"}
            </span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", skillsOpen && "rotate-180")} />
          </Button>
          {skillsOpen && (
            <div
              role="listbox"
              aria-label="Role / Skills"
              aria-multiselectable="true"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-2 shadow-md"
            >
              {options.skills.length === 0 ? (
                <p className="px-2 py-1.5 text-sm text-muted-foreground">No skills found in the open jobs.</p>
              ) : (
                options.skills.map(({ skill, count }) => (
                  <label
                    key={skill}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <Checkbox
                      checked={selected.includes(skill)}
                      onCheckedChange={() => onChange(toggleSkill(value, skill))}
                      aria-label={skill}
                    />
                    <span className="flex-1 truncate">{skill}</span>
                    <span className="text-xs text-muted-foreground">{count}</span>
                  </label>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {hasActiveFilters(value) && (
        <Button type="button" variant="ghost" className="h-9" onClick={() => onChange({})}>
          <X className="mr-1 h-4 w-4" /> Clear filters
        </Button>
      )}
    </div>
  );
}
