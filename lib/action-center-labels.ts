// Human labels for Action Center cards.
//
// The backend sets `title` from Action Center Settings -> Title by DocType. That
// mapping is optional, so items often arrive with a blank title. Showing a bare
// "Task" tells the candidate nothing about what is waiting for them, so we
// derive the action type from the item's `reference_doctype` instead.

const DOCTYPE_LABELS: Record<string, string> = {
  "Job Applicant Pre Offer Form": "Pre-Offer Form",
  "Job Offer": "Offer Letter",
  "Employee Onboarding": "Onboarding",
  "Job Applicant": "Pre-Onboarding Form",
  "Direct Applicant Form Request": "Applicant Form",
  "CTC Proposal": "CTC Proposal",
}

/**
 * Candidate-facing label for an action item's `reference_doctype`.
 * Unknown doctypes fall back to their own name (underscores to spaces,
 * title-cased); a blank doctype yields "".
 */
export function actionTypeLabel(referenceDoctype?: string | null): string {
  const doctype = (referenceDoctype || "").trim()
  if (!doctype) return ""

  const mapped = DOCTYPE_LABELS[doctype]
  if (mapped) return mapped

  return doctype
    .replace(/_/g, " ")
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

/**
 * Title shown on a task card: the configured title when there is one, else the
 * action type derived from the doctype, else the generic "Task".
 */
export function resolveTaskTitle(
  title?: string | null,
  referenceDoctype?: string | null,
): string {
  const configured = (title || "").trim()
  if (configured) return configured

  return actionTypeLabel(referenceDoctype) || "Task"
}

// ── Raise a Request types ──────────────────────────────────────────
//
// HR keeps the request types in cn-recruitment's Candidate Request Type master;
// the dialog loads the enabled ones from get_request_types. Requests saved
// before that master existed hold a short code instead of the label.

export interface RequestTypeOption {
  value: string
  label: string
}

/** The codes older requests store, with the label each one stands for. */
export const LEGACY_REQUEST_TYPE_LABELS: Record<string, string> = {
  general: "General",
  document: "Document Request",
  leave: "Leave Request",
  salary: "Salary Related",
  joining_date: "Extension of Joining Date",
  other: "Other",
}

/**
 * Offered when the request types cannot be loaded (a backend from before the
 * Candidate Request Type master). The values are the old codes, which both that
 * backend and the current one accept.
 */
export const FALLBACK_REQUEST_TYPES: RequestTypeOption[] = Object.entries(LEGACY_REQUEST_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
)

// Kept lowercase inside a title ("Extension of Joining Date"), capitalised when first.
const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to"])

/**
 * Title case, the same rule as cn-recruitment's `capitalise_words`: underscores
 * become spaces, spaces collapse, and each word's first letter is capitalised
 * with the rest kept as typed ("PF transfer" -> "PF Transfer"); small words stay
 * lowercase unless they open the title.
 */
export function capitaliseWords(text: string): string {
  return text
    .replace(/_/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ")
}

/**
 * What a request card shows for its type, always capitalised: the server's
 * `request_type_label` when it sent one, else the label for an old code, else
 * the stored value in title case (a free-text value saved before the fixed list,
 * such as "date change"), else "General".
 */
export function requestTypeLabel(requestType?: string | null, serverLabel?: string | null): string {
  const label = (serverLabel || "").trim()
  if (label) return label
  const value = (requestType || "").trim()
  if (!value) return "General"
  return LEGACY_REQUEST_TYPE_LABELS[value] ?? capitaliseWords(value)
}
