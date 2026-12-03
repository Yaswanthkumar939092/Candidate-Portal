import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { OpenJobsFilters } from "@/components/jobs/open-jobs-filters";
import type { OpenJobFilterOptions } from "@/types/job";

const options: OpenJobFilterOptions = {
  location_enabled: true,
  skills_enabled: true,
  countries: ["India", "Oman"],
  states: ["Karnataka", "Maharashtra"],
  cities: ["Mumbai", "Pune"],
  skills: [{ skill: "Python", count: 3 }, { skill: "SQL", count: 1 }],
};

describe("OpenJobsFilters", () => {
  // OJF-3 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("keeps State disabled until a country is chosen and City until a state is", () => {
    const { rerender } = render(<OpenJobsFilters options={options} value={{}} onChange={vi.fn()} />);
    expect(screen.getByLabelText("State")).toBeDisabled();
    expect(screen.getByLabelText("City")).toBeDisabled();
    rerender(<OpenJobsFilters options={options} value={{ country: "India" }} onChange={vi.fn()} />);
    expect(screen.getByLabelText("State")).not.toBeDisabled();
    expect(screen.getByLabelText("City")).toBeDisabled();
    rerender(<OpenJobsFilters options={options} value={{ country: "India", state: "Maharashtra" }} onChange={vi.fn()} />);
    expect(screen.getByLabelText("City")).not.toBeDisabled();
  });

  // OJF-3 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("choosing a country reports it and drops the lower levels", () => {
    const onChange = vi.fn();
    render(<OpenJobsFilters options={options} value={{ country: "India", state: "Maharashtra", city: "Pune" }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Country"), { target: { value: "Oman" } });
    expect(onChange).toHaveBeenCalledWith({ country: "Oman", state: undefined, city: undefined });
  });

  // OJF-5 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("multi-select: ticking a second skill keeps the first", () => {
    const onChange = vi.fn();
    render(<OpenJobsFilters options={options} value={{ skills: ["Python"] }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Role \/ Skills \(1\)/ }));
    expect(screen.getByRole("checkbox", { name: "Python" })).toHaveAttribute("data-state", "checked");
    fireEvent.click(screen.getByRole("checkbox", { name: "SQL" }));
    expect(onChange).toHaveBeenCalledWith({ skills: ["Python", "SQL"] });
  });

  // OJF-7 (docs/spec/features/open-jobs-location-skill-filters.md)
  it("draws only the filters the site switched on, and nothing when both are off", () => {
    const { rerender, container } = render(
      <OpenJobsFilters options={{ ...options, location_enabled: false }} value={{}} onChange={vi.fn()} />,
    );
    expect(screen.queryByLabelText("Country")).toBeNull();
    expect(screen.getByRole("button", { name: /Role \/ Skills/ })).toBeInTheDocument();
    rerender(<OpenJobsFilters options={{ ...options, skills_enabled: false }} value={{}} onChange={vi.fn()} />);
    expect(screen.getByLabelText("Country")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Role \/ Skills/ })).toBeNull();
    rerender(<OpenJobsFilters options={{ ...options, location_enabled: false, skills_enabled: false }} value={{}} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("Clear filters appears only with a filter chosen and resets all of them", () => {
    const onChange = vi.fn();
    const { rerender } = render(<OpenJobsFilters options={options} value={{}} onChange={onChange} />);
    expect(screen.queryByRole("button", { name: /Clear filters/ })).toBeNull();
    rerender(<OpenJobsFilters options={options} value={{ country: "India", skills: ["SQL"] }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(onChange).toHaveBeenCalledWith({});
  });
});
