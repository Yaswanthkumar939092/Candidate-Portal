import { describe, it, expect } from "vitest"
import {
  actionTypeLabel,
  resolveTaskTitle,
  requestTypeLabel,
  capitaliseWords,
  FALLBACK_REQUEST_TYPES,
  LEGACY_REQUEST_TYPE_LABELS,
} from "@/lib/action-center-labels"

describe("actionTypeLabel", () => {
  it.each([
    ["Job Applicant Pre Offer Form", "Pre-Offer Form"],
    ["Job Offer", "Offer Letter"],
    ["Employee Onboarding", "Onboarding"],
    ["Job Applicant", "Pre-Onboarding Form"],
    ["Direct Applicant Form Request", "Applicant Form"],
    ["CTC Proposal", "CTC Proposal"],
  ])("maps the known doctype %s to %s", (doctype, expected) => {
    expect(actionTypeLabel(doctype)).toBe(expected)
  })

  it("falls back to the doctype name for an unmapped doctype", () => {
    expect(actionTypeLabel("Salary Structure Assignment")).toBe(
      "Salary Structure Assignment"
    )
  })

  it("turns underscores into spaces and title-cases an unmapped doctype", () => {
    expect(actionTypeLabel("custom_background_check")).toBe(
      "Custom Background Check"
    )
  })

  it("returns an empty string for a blank, missing or whitespace doctype", () => {
    expect(actionTypeLabel("")).toBe("")
    expect(actionTypeLabel("   ")).toBe("")
    expect(actionTypeLabel(undefined)).toBe("")
    expect(actionTypeLabel(null)).toBe("")
  })
})

describe("resolveTaskTitle", () => {
  it("prefers a configured title over the derived action type", () => {
    expect(resolveTaskTitle("Sign your offer", "Job Offer")).toBe(
      "Sign your offer"
    )
  })

  it("derives the action type when the configured title is blank", () => {
    expect(resolveTaskTitle("", "Job Applicant Pre Offer Form")).toBe(
      "Pre-Offer Form"
    )
    expect(resolveTaskTitle("   ", "Employee Onboarding")).toBe("Onboarding")
    expect(resolveTaskTitle(undefined, "CTC Proposal")).toBe("CTC Proposal")
  })

  it("only falls back to 'Task' when the doctype is blank too", () => {
    expect(resolveTaskTitle("", "")).toBe("Task")
    expect(resolveTaskTitle(undefined, undefined)).toBe("Task")
  })
})


describe("requestTypeLabel (Raise a Request types)", () => {
  // Spec: CAND-07-A9.6A (docs/spec/clauses/07-services-and-hooks.md#cand-07-a9-6a)
  it("shows the server label, else the label of an old code, else the stored value, else General", () => {
    expect(requestTypeLabel("general", "General")).toBe("General")
    expect(requestTypeLabel("Bank Details", "Bank Details")).toBe("Bank Details")
    expect(requestTypeLabel("general")).toBe("General")
    expect(requestTypeLabel("joining_date")).toBe("Extension of Joining Date")
    expect(requestTypeLabel("salary", "")).toBe("Salary Related")
    expect(requestTypeLabel("Leave Request")).toBe("Leave Request")
    expect(requestTypeLabel("")).toBe("General")
    expect(requestTypeLabel(null, null)).toBe("General")
  })

  // Spec: CAND-07-A9.6D (docs/spec/clauses/07-services-and-hooks.md#cand-07-a9-6d)
  it("title-cases any other stored value, keeping acronyms and small words, so nothing shows in lowercase", () => {
    expect(requestTypeLabel("date change")).toBe("Date Change")
    expect(requestTypeLabel("date_change")).toBe("Date Change")
    expect(requestTypeLabel("PF transfer")).toBe("PF Transfer")
    expect(requestTypeLabel("request for leave")).toBe("Request for Leave")
    expect(capitaliseWords("extension of joining date")).toBe("Extension of Joining Date")
    expect(capitaliseWords("of  course")).toBe("Of Course")
    // A server label is shown as sent.
    expect(requestTypeLabel("date change", "Date Change")).toBe("Date Change")
  })

  it("offers the six old codes, labelled, as the fallback list", () => {
    expect(FALLBACK_REQUEST_TYPES.map((t) => t.value)).toEqual(Object.keys(LEGACY_REQUEST_TYPE_LABELS))
    expect(FALLBACK_REQUEST_TYPES.find((t) => t.value === "joining_date")?.label).toBe("Extension of Joining Date")
    expect(FALLBACK_REQUEST_TYPES.every((t) => /^[A-Z]/.test(t.label))).toBe(true)
  })
})
