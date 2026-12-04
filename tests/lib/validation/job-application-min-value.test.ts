// Spec: JAF-1 (docs/spec/features/job-application-form-fixes.md#jaf-1)
// The minimum comes from Job Applicant Profile Settings (field.min_value); no field
// name and no amount is known to the code.
import { describe, expect, it } from "vitest";
import { meetsMinimum, validateJobAppField } from "@/lib/validation/job-application-validation";

const current = { fieldname: "custom_current_ctc", label: "Current CTC", fieldtype: "Data", min_value: 100000 };
const units = { fieldname: "custom_units", label: "Units", fieldtype: "Int", min_value: 3 };

describe("configured minimum value", () => {
  it("refuses a value under the configured minimum", () => {
    for (const value of ["400", "99999", "99,999", "0", 500]) {
      expect(validateJobAppField(current, value)?.message).toBe("Current CTC must be at least ₹1,00,000");
    }
    expect(validateJobAppField(units, "2")?.message).toBe("Units must be at least 3");
  });

  it("accepts a value at or above it", () => {
    for (const value of ["100000", "1,00,000", "₹ 4,50,000", "Rs. 120000", "500000.50", 1000000]) {
      expect(validateJobAppField(current, value)).toBeNull();
    }
    expect(validateJobAppField(units, 3)).toBeNull();
  });

  it("refuses a value that is not a number", () => {
    for (const value of ["abc", "12a", "1e9"]) {
      expect(validateJobAppField(current, value)?.type).toBe("min");
    }
  });

  it("limits nothing without a configured minimum, whatever the field is called", () => {
    const { min_value: _unused, ...noRule } = current;
    expect(validateJobAppField(noRule, "400")).toBeNull();
    expect(validateJobAppField({ ...current, min_value: 0 }, "400")).toBeNull();
    expect(validateJobAppField(current, "")).toBeNull();
    expect(validateJobAppField(current, null)).toBeNull();
  });

  it("reads typed amounts the same way as the server", () => {
    expect(meetsMinimum("₹1,00,000", 100000)).toBe(true);
    expect(meetsMinimum("-5", 1)).toBe(false);
    expect(meetsMinimum("  9 ", 9)).toBe(true);
  });
});
