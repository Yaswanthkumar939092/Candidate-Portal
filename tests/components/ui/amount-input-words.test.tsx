// Spec: JAF-2 (docs/spec/features/job-application-form-fixes.md#jaf-2)
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AmountInput } from "@/components/ui/amount";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderInput(value: string) {
  return render(
    <TooltipProvider>
      <AmountInput id="ctc" value={value} onValueChange={vi.fn()} adornment={<span data-testid="status" />} />
    </TooltipProvider>,
  );
}

describe("AmountInput amount in words", () => {
  it("shows the amount in words below the input", () => {
    renderInput("400");
    const words = screen.getByTestId("amount-in-words");
    expect(words).toHaveTextContent("Four Hundred Rupees");
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-describedby", words.id);
    expect(screen.getByRole("textbox")).toHaveValue("400");
  });

  it("groups Indian style and reads lakhs", () => {
    renderInput("1250000");
    expect(screen.getByRole("textbox")).toHaveValue("12,50,000");
    expect(screen.getByTestId("amount-in-words")).toHaveTextContent("Twelve Lakh Fifty Thousand Rupees");
  });

  it("shows no words when empty", () => {
    renderInput("");
    expect(screen.queryByTestId("amount-in-words")).toBeNull();
  });

  it("keeps the adornment inside the input box, not next to the words", () => {
    renderInput("400");
    const status = screen.getByTestId("status");
    expect(status.parentElement).toContainElement(screen.getByRole("textbox"));
    expect(status.parentElement).not.toContainElement(screen.getByTestId("amount-in-words"));
  });
});
