// Spec: JAF-3, JAF-4 (docs/spec/features/job-application-form-fixes.md#jaf-3); RV-3, RV-4 (docs/spec/features/job-application-review-cards.md)
import { describe, expect, it } from "vitest";
import {
  buildReviewChips,
  formatFieldValue,
  formatStepLabel,
  maskValue,
  reviewStepIcon,
} from "@/lib/utils/job-application-display";

describe("formatStepLabel", () => {
  it("humanises identifier-like names and drops a trailing section word", () => {
    expect(formatStepLabel("basic_information")).toBe("Basic Information");
    expect(formatStepLabel("personal_details_emp_lead_section")).toBe("Personal Details Emp Lead");
    expect(formatStepLabel("_address__details_")).toBe("Address Details");
  });

  it("leaves a written label unchanged", () => {
    expect(formatStepLabel("Salary Expectation")).toBe("Salary Expectation");
    expect(formatStepLabel("Source and Rating")).toBe("Source and Rating");
    expect(formatStepLabel("General")).toBe("General");
    expect(formatStepLabel("")).toBe("");
    expect(formatStepLabel(undefined)).toBe("");
  });
});

describe("formatFieldValue", () => {
  it("formats dates as DD-MM-YYYY without shifting the day", () => {
    expect(formatFieldValue({ fieldname: "dob", fieldtype: "Date" }, "2001-10-12")).toBe("12-10-2001");
  });

  it("formats amounts with the rupee sign and Indian grouping", () => {
    expect(formatFieldValue({ fieldname: "custom_current_ctc", label: "Current CTC", fieldtype: "Data" }, "500000")).toBe("₹5,00,000");
    expect(formatFieldValue({ fieldname: "custom_expected_ctc", label: "Expected CTC", fieldtype: "Data" }, 1000000)).toBe("₹10,00,000");
  });

  it("masks a field configured with Mask in Review, only in the summary", () => {
    const aadhaar = { fieldname: "custom_aadhaar_number", label: "Aadhaar Number", fieldtype: "Data", mask: 1 };
    const pan = { fieldname: "custom_pan_number", label: "PAN Number", fieldtype: "Data", mask: 1 };
    expect(formatFieldValue(aadhaar, "956567826901", { mask: true })).toBe("XXXXXXXX6901");
    expect(formatFieldValue(pan, "PLJPS5203Q", { mask: true })).toBe("XXXXXX203Q");
    expect(formatFieldValue(pan, "PLJPS5203Q")).toBe("PLJPS5203Q");
    expect(maskValue("1234")).toBe("1234");
  });

  it("masks nothing by name: a PAN field without Mask in Review shows in full", () => {
    const pan = { fieldname: "custom_pan_number", label: "PAN Number", fieldtype: "Data" };
    expect(formatFieldValue(pan, "PLJPS5203Q", { mask: true })).toBe("PLJPS5203Q");
    const anyName = { fieldname: "custom_employee_code", label: "Employee Code", fieldtype: "Data", mask: 1 };
    expect(formatFieldValue(anyName, "EMP-00912", { mask: true })).toBe("XXXXX0912");
  });
});

// The JAF-4 values, read as one line: the chips joined by " · ".
const buildReviewSummary = (...args: Parameters<typeof buildReviewChips>) => buildReviewChips(...args).chips.join(" · ");

describe("buildReviewChips: JAF-4 values", () => {
  const salary = [
    { fieldname: "custom_salary_currency", label: "Currency", fieldtype: "Link" },
    { fieldname: "custom_current_ctc", label: "Current CTC", fieldtype: "Data" },
    { fieldname: "custom_expected_ctc", label: "Expected CTC", fieldtype: "Data" },
  ];

  it("joins up to three formatted values with a middle dot", () => {
    expect(buildReviewSummary(salary, { custom_salary_currency: "INR", custom_current_ctc: "500000", custom_expected_ctc: "1000000" }))
      .toBe("INR · ₹5,00,000 · ₹10,00,000");
  });

  it("includes numbers, skips hidden, empty, checkbox and attachment fields", () => {
    const fields = [
      { fieldname: "hidden", label: "Hidden", fieldtype: "Data", hidden: 1 },
      { fieldname: "agree", label: "Agree", fieldtype: "Check" },
      { fieldname: "resume", label: "Resume", fieldtype: "Attach" },
      { fieldname: "rating", label: "Rating", fieldtype: "Int" },
      { fieldname: "source", label: "Source", fieldtype: "Select" },
    ];
    expect(buildReviewSummary(fields, { hidden: "x", agree: 1, resume: "/files/a.pdf", rating: 5, source: "associate" })).toBe("5 · associate");
  });

  it("masks configured fields and formats dates in the summary", () => {
    const fields = [
      { fieldname: "custom_aadhaar_number", label: "Aadhaar Number", fieldtype: "Data", mask: 1 },
      { fieldname: "custom_pan_number", label: "PAN", fieldtype: "Data", mask: 1 },
      { fieldname: "date_of_birth", label: "Date of Birth", fieldtype: "Date" },
    ];
    expect(buildReviewSummary(fields, { custom_aadhaar_number: "956567826901", custom_pan_number: "PLJPS5203Q", date_of_birth: "2001-10-12" }))
      .toBe("XXXXXXXX6901 · XXXXXX203Q · 12-10-2001");
  });

  it("summarises a table step by its rows", () => {
    const fields = [{ fieldname: "custom_education", label: "Educational Qualification", fieldtype: "Table" }];
    expect(buildReviewSummary(fields, { custom_education: [] })).toBe("No Educational Qualification added");
    expect(buildReviewSummary(fields, { custom_education: [{}, {}] })).toBe("2 Educational Qualification added");
  });

  it("says when a step has nothing filled", () => {
    expect(buildReviewSummary(salary, {})).toBe("Not filled");
    expect(buildReviewSummary(salary, undefined)).toBe("Not filled");
  });
});

describe("buildReviewChips", () => {
  const salary = [
    { fieldname: "custom_salary_currency", label: "Currency", fieldtype: "Link" },
    { fieldname: "custom_current_ctc", label: "Current CTC", fieldtype: "Data" },
    { fieldname: "custom_expected_ctc", label: "Expected CTC", fieldtype: "Data", mask: 0 },
    { fieldname: "notes", label: "Notes", fieldtype: "Data" },
  ];

  it("gives up to three formatted values, one per chip", () => {
    expect(buildReviewChips(salary, { custom_salary_currency: "INR", custom_current_ctc: "500000", custom_expected_ctc: "1000000", notes: "x" }))
      .toEqual({ chips: ["INR", "₹5,00,000", "₹10,00,000"], filled: true });
  });

  it("gives one chip for a table step", () => {
    const fields = [{ fieldname: "custom_education", label: "Educational Qualification", fieldtype: "Table" }];
    expect(buildReviewChips(fields, { custom_education: [{}] })).toEqual({ chips: ["1 Educational Qualification added"], filled: true });
    expect(buildReviewChips(fields, {})).toEqual({ chips: ["No Educational Qualification added"], filled: false });
  });

  it("says Not filled when nothing is filled", () => {
    expect(buildReviewChips(salary, undefined)).toEqual({ chips: ["Not filled"], filled: false });
  });
});

describe("reviewStepIcon", () => {
  it.each([
    ["Basic Details", "user"],
    ["Education Details", "education"],
    ["Professional Details", "work"],
    ["Work History", "work"],
    ["Address Information", "address"],
    ["Salary Expectation", "salary"],
    ["Current CTC", "salary"],
    ["Source and Rating", "rating"],
    ["Basic Information", "calendar"],
    ["Date of Birth", "calendar"],
    ["Contact", "user"],
    ["Personal Details Emp Lead", "document"],
    ["", "document"],
  ])("%s -> %s", (title, icon) => {
    expect(reviewStepIcon(title)).toBe(icon);
  });

  it("takes the first matching rule", () => {
    expect(reviewStepIcon("Education and Work")).toBe("education");
  });
});
