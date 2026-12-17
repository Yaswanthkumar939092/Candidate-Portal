/**
 * Validation helpers for the Job Application form.
 *
 * This module mirrors the pattern used in onboarding-validation.ts but is
 * scoped to the job-application flow so the two can evolve independently.
 *
 * Currently validates:
 *  • A field's configured digit count (`digits`, Job Applicant Profile Settings
 *    → VALUE RULES) → a filled value must be exactly that many digits (JDR-2,
 *    docs/spec/features/job-application-digits-rule.md)
 *  • Phone / mobile / contact number fields with no configured digit count →
 *    must be exactly 10 digits (the older guess by name, kept as the fallback)
 *  • A field's configured minimum (`min_value`, Job Applicant Profile Settings
 *    → VALUE RULES) → a filled value must be a number at least that (JAF-1,
 *    docs/spec/features/job-application-form-fixes.md)
 *  • A date with a latest allowed date (`max_date`, the Date of Birth for the
 *    opening's minimum age) → must not be after it (MA-3,
 *    docs/spec/features/job-application-minimum-age.md)
 *
 * More field-level validations can be added to `validateJobAppField` later.
 */

import { formatFieldValue } from "@/lib/utils/job-application-display";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface JobAppFieldValidationError {
  type: string;
  message: string;
}

export interface JobAppField {
  fieldname: string;
  label: string;
  fieldtype: string;
  options?: string;
  reqd?: number | boolean;
  is_mandatory?: number | boolean;
  hidden?: number | boolean;
  /** Configured minimum; 0 or absent = none. */
  min_value?: number;
  /** Configured exact digit count; 0 or absent = none. */
  digits?: number;
  /** Latest allowed date and the minimum age behind it (Date of Birth, MA-3). */
  max_date?: string;
  minimum_age?: number;
  stage_requirement?: {
    fieldname: string;
    doctype: string;
    required_stages: string[];
  };
}

// ─── Regex patterns ───────────────────────────────────────────────────────────

const PHONE_REGEX = /^\d{10}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;
// Ignored when counting digits: how people group a number they type. Same rule as
// the server (cn-recruitment _common._has_digits).
const DIGIT_GROUPING = /[\s\-.()]/g;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns `true` when the field's name or label indicates it captures a
 * phone / mobile / contact number.
 */
function isPhoneField(fieldname: string, label: string): boolean {
  const labelLower = (label || "").toLowerCase();
  const nameLower = (fieldname || "").toLowerCase();

  return (
    labelLower.includes("mobile") ||
    labelLower.includes("contact number") ||
    labelLower.includes("contact no") ||
    labelLower.includes("phone") ||
    nameLower.includes("mobile") ||
    nameLower.includes("phone") ||
    nameLower.includes("contact_no") ||
    nameLower.includes("contactnumber") ||
    nameLower.includes("contact_number")
  );
}

/** Whether `value` is exactly `count` digits once spaces, hyphens, dots and brackets are dropped. */
export function hasExactDigits(value: string, count: number): boolean {
  const digits = value.replace(DIGIT_GROUPING, "");
  return digits.length === count && /^[0-9]+$/.test(digits);
}

// A typed amount once separators and spaces are gone: an optional leading currency
// sign or word ("₹", "Rs."), the number, nothing after it. Same rule as the server
// (cn-recruitment _common._at_least).
const TYPED_NUMBER = /^[^\d-]*?(-?\d+(?:\.\d+)?)$/;

/** Whether `value` reads as a number no smaller than `minimum`. */
export function meetsMinimum(value: string, minimum: number): boolean {
  const match = TYPED_NUMBER.exec(value.replace(/[,\s]/g, ""));
  return !!match && Number(match[1]) >= minimum;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Validate a single job-application field value against known pattern rules.
 *
 * Returns a `JobAppFieldValidationError` when the value is invalid, or `null`
 * when the value is valid (or empty — emptiness is handled by the required-field
 * check, not here).
 */
export function validateJobAppField(
  field: JobAppField,
  value: unknown,
): JobAppFieldValidationError | null {
  // Skip empty values — required-field checks handle that separately
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const normalizedValue =
    typeof value === "string" ? value.trim() : String(value).trim();

  if (normalizedValue === "") {
    return null;
  }

  // ── Configured digit count (Job Applicant Profile Settings) ─────────────
  const digits = Number(field.digits) || 0;
  if (digits > 0) {
    if (!hasExactDigits(normalizedValue, digits)) {
      return {
        type: "digits",
        message: `${field.label || field.fieldname} must be exactly ${digits} digits`,
      };
    }
  } else if (
    // ── Phone / mobile guessed by name: only when nothing is configured ──
    isPhoneField(field.fieldname, field.label) &&
    !PHONE_REGEX.test(normalizedValue)
  ) {
    return {
      type: "pattern",
      message: "Please enter a valid 10-digit phone number",
    };
  }

  // ── Configured minimum (Job Applicant Profile Settings) ──────────────────
  const minimum = Number(field.min_value) || 0;
  if (minimum > 0 && !meetsMinimum(normalizedValue, minimum)) {
    return {
      type: "min",
      message: `${field.label || field.fieldname} must be at least ${formatFieldValue(field, minimum)}`,
    };
  }

  // ── Minimum age (Date of Birth after the latest allowed date) ────────────
  // ISO dates compare as text; anything else is left to the server's check.
  if (field.max_date && ISO_DATE.test(normalizedValue) && normalizedValue.slice(0, 10) > field.max_date) {
    return {
      type: "minimum_age",
      message: `You do not meet the minimum age criteria. The minimum required age is ${Number(field.minimum_age) || 18} years.`,
    };
  }

  // ── Expected DOJ — no past dates allowed ────────────────────────────────
  if (field.fieldname === "custom_expected_doj") {
    const selected = new Date(normalizedValue);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selected < today) {
      return {
        type: "date",
        message: "Expected date of joining cannot be before today",
      };
    }
  }

  // ── Table validation: Chronological checks ─────────────────────────────────
  if (field.fieldtype === "Table" && Array.isArray(value)) {
    const stageFieldName = field.stage_requirement?.fieldname;
    
    // Check if this table actually tracks education stages and years of passing
    // (by inspecting the first row for a year_of_passing field, if any)
    const tracksYears = value.some((row) => 'year_of_passing' in row);
    
    if (stageFieldName && tracksYears) {
      const EDUCATION_LEVEL_ORDER: Record<string, number> = {
        "10th": 1,
        "12th": 2,
        Graduation: 3,
        "Post Graduation": 4,
      };

      for (let i = 0; i < value.length; i++) {
        const row = value[i];
        const currentLevel = String(row?.[stageFieldName] || "").trim();
        const currentYearStr = String(row?.year_of_passing || "").trim();
        const currentRank = EDUCATION_LEVEL_ORDER[currentLevel];
        const currentYear = parseInt(currentYearStr, 10);

        if (currentRank && !isNaN(currentYear)) {
          let maxLowerYear = 0;
          let maxLowerLevel = "";
          for (let j = 0; j < value.length; j++) {
            if (i === j) continue;
            const otherRow = value[j];
            const otherLevel = String(otherRow?.[stageFieldName] || "").trim();
            const otherYearStr = String(otherRow?.year_of_passing || "").trim();
            const otherRank = EDUCATION_LEVEL_ORDER[otherLevel];
            const otherYear = parseInt(otherYearStr, 10);

            if (otherRank && otherRank < currentRank && !isNaN(otherYear)) {
              if (otherYear > maxLowerYear) {
                maxLowerYear = otherYear;
                maxLowerLevel = otherLevel;
              }
            }
          }
          if (maxLowerYear > 0 && currentYear <= maxLowerYear) {
            return {
              type: "table",
              message: `Year for ${currentLevel} must be after ${maxLowerLevel} (${maxLowerYear})`,
            };
          }
        }
      }
    }
  }

  return null;
}

/**
 * Validate all visible fields in a list and return a map of
 * `fieldname → error message` for every field that fails validation.
 *
 * This intentionally does **not** check for required-ness — that is handled
 * separately by the form's `validateRequiredFields` function.
 */
export function validateJobAppFields(
  fields: JobAppField[],
  values: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};

  fields.forEach((field) => {
    if (field.hidden) return;

    const error = validateJobAppField(field, values[field.fieldname]);
    if (error) {
      errors[field.fieldname] = error.message;
    }
  });

  return errors;
}
