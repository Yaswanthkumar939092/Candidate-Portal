// Spec: JDR-2 (docs/spec/features/job-application-digits-rule.md#jdr-2)
// The digit count comes from Job Applicant Profile Settings (field.digits). The
// portal's older phone guess stays only for a field with no configured rule.
import { describe, expect, it } from "vitest";
import { validateJobAppField } from "@/lib/validation/job-application-validation";

const phone = { fieldname: "phone_number", label: "Phone Number", fieldtype: "Data", digits: 10 };
const code = { fieldname: "custom_branch_code", label: "Branch Code", fieldtype: "Data", digits: 6 };

describe("configured digit count", () => {
  it("refuses too few or too many digits, naming the field", () => {
    for (const value of ["8882", "98765432101", 8882]) {
      expect(validateJobAppField(phone, value)?.message).toBe("Phone Number must be exactly 10 digits");
    }
    expect(validateJobAppField(code, "12345")?.message).toBe("Branch Code must be exactly 6 digits");
  });

  it("accepts exactly that many digits, ignoring spaces, hyphens, dots and brackets", () => {
    for (const value of ["8882695304", "98765 43210", "98765-43210", "(987) 654.3210", 9876543210]) {
      expect(validateJobAppField(phone, value)).toBeNull();
    }
    expect(validateJobAppField(code, "560001")).toBeNull();
  });

  it("refuses any other character, a country code included", () => {
    for (const value of ["+919876543210", "98765abcde"]) {
      expect(validateJobAppField(phone, value)?.type).toBe("digits");
    }
  });

  it("lets an empty optional field through", () => {
    for (const value of ["", "   ", null, undefined]) expect(validateJobAppField(phone, value)).toBeNull();
  });

  it("limits nothing without a rule unless the field is guessed to be a phone, as before", () => {
    expect(validateJobAppField({ fieldname: "custom_code", label: "Code", fieldtype: "Data" }, "12")).toBeNull();
    expect(validateJobAppField({ fieldname: "phone_number", label: "Phone Number", fieldtype: "Data" }, "8882")?.message).toBe(
      "Please enter a valid 10-digit phone number",
    );
  });

  it("a configured count replaces the phone guess on that field", () => {
    const twelve = { ...phone, digits: 12 };
    expect(validateJobAppField(twelve, "919876543210")).toBeNull();
    expect(validateJobAppField(twelve, "9876543210")?.message).toBe("Phone Number must be exactly 12 digits");
  });
});
