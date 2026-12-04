// Spec: JDR-3, JDR-4 (docs/spec/features/job-application-digits-rule.md#jdr-3)
// A value the form loads (saved draft, account pre-fill) is held to the field rules as
// soon as the step renders, not only when the candidate types or presses Next Step.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";

vi.mock("@/lib/contexts/job-application-context", () => ({ useJobApp: () => ({ setStepData: vi.fn() }) }));
vi.mock("@/lib/contexts/auth-context", () => ({ useAuth: () => ({ user: { email: "candidate@example.invalid" } }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));
vi.mock("@/lib/hooks/useJobOpening", () => ({ useCreateJobApplicant: () => ({ mutate: vi.fn(), isPending: false }), useRefreshDrafts: () => vi.fn() }));
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { JobApplicationStep } from "@/components/jobs/job-applicant/DynamicField";

const tabWith = (field: Record<string, unknown>) => ({
  tab: "Basic Details",
  sections: [{ section: "Details", fields: [{ fieldname: "phone_number", label: "Phone Number", fieldtype: "Data", options: "Phone", reqd: 0, ...field }] }],
});

function Step({ values, field = {} }: { values: Record<string, unknown>; field?: Record<string, unknown> }) {
  const methods = useForm({ defaultValues: values });
  return (
    <JobApplicationStep tab={tabWith(field) as any} stepKey="basic_details" currentStep={0} totalSteps={2} jobID="OPENING-TEST" onNext={() => {}} onPrev={() => {}} methods={methods} />
  );
}

const phoneInput = (container: HTMLElement) => container.querySelector('[data-fieldname="phone_number"] input') as HTMLInputElement;

describe("rules on values the form loads", () => {
  it("shows the configured digit rule on a loaded value without any typing", () => {
    render(<Step values={{ phone_number: "8882" }} field={{ digits: 10 }} />);
    expect(screen.getByText("Phone Number must be exactly 10 digits")).toBeTruthy();
  });

  it("shows the phone guess on a loaded value when nothing is configured", () => {
    render(<Step values={{ phone_number: "8882" }} />);
    expect(screen.getByText("Please enter a valid 10-digit phone number")).toBeTruthy();
  });

  it("removes the message once the value is corrected", () => {
    const { container } = render(<Step values={{ phone_number: "8882" }} field={{ digits: 10 }} />);
    fireEvent.change(phoneInput(container), { target: { value: "8882695304" } });
    expect(screen.queryByText(/must be exactly 10 digits/)).toBeNull();
  });

  it("shows nothing for a valid or empty loaded value", () => {
    render(<Step values={{ phone_number: "8882695304" }} field={{ digits: 10 }} />);
    expect(screen.queryByText(/digits|10-digit/)).toBeNull();
  });

  it("shows nothing for an empty field before Next Step", () => {
    render(<Step values={{}} field={{ digits: 10, reqd: 1 }} />);
    expect(screen.queryByText(/digits|10-digit|required/)).toBeNull();
  });

  it("caps the phone input at the configured digit count, else 10", () => {
    const twelve = render(<Step values={{}} field={{ digits: 12 }} />);
    expect(phoneInput(twelve.container).maxLength).toBe(12);
    fireEvent.change(phoneInput(twelve.container), { target: { value: "91987654321099" } });
    expect(phoneInput(twelve.container).value).toBe("919876543210");
    twelve.unmount();
    const plain = render(<Step values={{}} />);
    expect(phoneInput(plain.container).maxLength).toBe(10);
  });
});
