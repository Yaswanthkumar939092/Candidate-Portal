/**
 * How job-application values are shown back to the candidate: step names and
 * the one-line summary of a review row. Display only — nothing here changes
 * the values that are saved or submitted.
 *
 * Spec: docs/spec/features/job-application-form-fixes.md (JAF-3, JAF-4).
 */
import { formatDateDDMMYYYY, formatIndianAmount, isMonetaryField } from "@/lib/utils";

export interface DisplayField {
  fieldname: string;
  label?: string;
  fieldtype?: string;
  hidden?: number | boolean;
  /** Mask in Review, configured per field in Job Applicant Profile Settings. */
  mask?: number | boolean;
}

/**
 * A step name as the candidate should read it.
 *
 * Section labels come from the Job Applicant layout, and some are saved as
 * identifiers (`personal_details_emp_lead_section`). Those are humanised; a
 * label that already has spaces is shown as written.
 */
export function formatStepLabel(raw: string | null | undefined): string {
  const label = (raw ?? "").trim();
  if (!label || /\s/.test(label) || !label.includes("_")) return label;
  const words = label.split("_").filter(Boolean);
  if (words.length > 1 && words[words.length - 1].toLowerCase() === "section") words.pop();
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

/** Everything but the last 4 characters replaced by `X`. */
export function maskValue(value: string): string {
  const v = value.replace(/\s+/g, "");
  if (v.length <= 4) return v;
  return "X".repeat(v.length - 4) + v.slice(-4);
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

function formatDate(value: string): string {
  // Read YYYY-MM-DD as written: `new Date("2001-10-12")` is UTC midnight and
  // would show the previous day west of Greenwich.
  const m = ISO_DATE.exec(value);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return formatDateDDMMYYYY(value);
}

/**
 * One value formatted for display. With `mask` (the summary), a field marked
 * Mask in Review shows only its last 4 characters; the expanded review shows it
 * in full. Which fields are masked is configuration, never a name in code.
 */
export function formatFieldValue(field: DisplayField, value: unknown, { mask = false } = {}): string {
  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value) || typeof value === "object") return "";
  const text = String(value).trim();
  if (!text) return "";

  if (field.fieldtype === "Date" || field.fieldtype === "Datetime") return formatDate(text);
  if (isMonetaryField(field) && /\d/.test(text)) {
    const grouped = formatIndianAmount(text.replace(/,/g, ""));
    return grouped.startsWith("₹") ? grouped : `₹${grouped}`;
  }
  if (mask && field.mask) return maskValue(text);
  return text;
}

const SKIPPED_TYPES = new Set(["Table", "Table MultiSelect", "Attach", "Attach Image", "Check", "Section Break", "Column Break", "Tab Break", "HTML", "Button"]);

/**
 * The summary of a review row: up to three filled values in form order, joined
 * by " · ". A table step summarises its rows; an empty step says so.
 */
export function buildReviewSummary(
  fields: Array<DisplayField & { child_fields?: unknown }>,
  data: Record<string, unknown> | undefined,
): string {
  const values = data || {};
  const visible = fields.filter((f) => !f.hidden);

  const parts = visible
    .filter((f) => !SKIPPED_TYPES.has(f.fieldtype || ""))
    .map((f) => formatFieldValue(f, values[f.fieldname], { mask: true }))
    .filter(Boolean)
    .slice(0, 3);
  if (parts.length > 0) return parts.join(" · ");

  const table = visible.find((f) => f.fieldtype === "Table");
  if (table) {
    const rows = values[table.fieldname];
    const label = table.label || formatStepLabel(table.fieldname);
    return Array.isArray(rows) && rows.length > 0 ? `${rows.length} ${label} Added` : `No ${label} Added`;
  }
  return "Not filled";
}
