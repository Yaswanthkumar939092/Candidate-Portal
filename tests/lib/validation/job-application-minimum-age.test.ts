// Spec: MA-3, MA-4 (docs/spec/features/job-application-minimum-age.md#ma-3)
// The Date of Birth is checked against the opening's minimum age as soon as it is entered.
import { describe, expect, it } from "vitest";
import { validateJobAppField } from "@/lib/validation/job-application-validation";

const dob = (rule: Record<string, unknown> = { minimum_age: 21, max_date: "2005-12-17" }) => ({
  fieldname: "date_of_birth",
  label: "Date of Birth",
  fieldtype: "Date",
  ...rule,
});

describe("minimum age on the Date of Birth", () => {
  it("refuses a date after the latest allowed date with the age", () => {
    expect(validateJobAppField(dob(), "2005-12-18")).toEqual({
      type: "minimum_age",
      message: "You do not meet the minimum age criteria. The minimum required age is 21 years.",
    });
    expect(validateJobAppField(dob({ minimum_age: 18, max_date: "2008-12-17" }), "2010-01-01")?.message).toBe(
      "You do not meet the minimum age criteria. The minimum required age is 18 years.",
    );
  });

  it("accepts the latest allowed date and earlier", () => {
    expect(validateJobAppField(dob(), "2005-12-17")).toBeNull();
    expect(validateJobAppField(dob(), "1990-01-01")).toBeNull();
  });

  it("leaves empty to the required check", () => {
    expect(validateJobAppField(dob(), "")).toBeNull();
    expect(validateJobAppField(dob(), null)).toBeNull();
  });

  it("does not limit a field without a rule", () => {
    expect(validateJobAppField(dob({}), "2025-01-01")).toBeNull();
  });
});
