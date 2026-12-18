import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import NoRelevantJobPage from "@/app/(portal)/open-jobs/no-relevant-job/page";
import { NoRelevantJobLink } from "@/components/jobs/no-relevant-job-link";

const config = vi.fn();
const mutate = vi.fn();
vi.mock("@/lib/hooks/useUnassignedPool", () => ({
  useUnassignedPoolConfig: () => config(),
  useSubmitPoolResume: () => ({ mutate, isPending: false }),
}));

const ON = {
  data: { enabled: true, consent_notice: "I agree to be contacted.", max_file_mb: 5, allowed_types: ["pdf", "docx"] },
  isLoading: false,
  isError: false,
};

const pick = (file: File) =>
  fireEvent.change(screen.getByTestId("pool-resume-input"), { target: { files: [file] } });

beforeEach(() => {
  vi.clearAllMocks();
  config.mockReturnValue(ON);
});

describe("Couldn't find a relevant job page", () => {
  // UL-2, UL-3: the help text shows the limit that really applies.
  it("shows 4 MB when the server allows more, and the server's limit when it is smaller", () => {
    const { unmount } = render(<NoRelevantJobPage />);
    expect(screen.getByText("PDF, DOCX, up to 4 MB.")).toBeTruthy();
    unmount();
    config.mockReturnValue({ ...ON, data: { ...ON.data, max_file_mb: 2 } });
    render(<NoRelevantJobPage />);
    expect(screen.getByText("PDF, DOCX, up to 2 MB.")).toBeTruthy();
  });

  it("shows the consent notice from settings and keeps Submit disabled until a file and consent are given", () => {
    render(<NoRelevantJobPage />);
    expect(screen.getByText("I agree to be contacted.")).toBeTruthy();
    const submit = screen.getByRole("button", { name: /submit resume/i }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    pick(new File(["x"], "cv.pdf"));
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submit.disabled).toBe(false);
  });

  it("refuses a file type the settings do not allow, without calling the backend", () => {
    render(<NoRelevantJobPage />);
    pick(new File(["x"], "cv.exe"));
    expect(screen.getByRole("alert").textContent).toContain("PDF, DOCX");
    fireEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByRole("button", { name: /submit resume/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("refuses a file above the configured size", () => {
    render(<NoRelevantJobPage />);
    const big = new File(["x"], "cv.pdf");
    Object.defineProperty(big, "size", { value: 5 * 1024 * 1024 + 1 });
    pick(big);
    expect(screen.getByRole("alert").textContent).toBe("This file is larger than 4 MB. Please upload a smaller file.");
  });

  it("submits the file with consent and shows the confirmation", async () => {
    mutate.mockImplementation((_vars, opts) => opts.onSuccess());
    render(<NoRelevantJobPage />);
    const file = new File(["x"], "cv.pdf");
    pick(file);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /submit resume/i }));
    expect(mutate.mock.calls[0][0]).toEqual({ file, consent: true });
    await waitFor(() => expect(screen.getByText(/we have your resume/i)).toBeTruthy());
  });

  it("shows the server's refusal and stays on the form", async () => {
    mutate.mockImplementation((_vars, opts) => opts.onError(new Error("This file does not look like a PDF file.")));
    render(<NoRelevantJobPage />);
    pick(new File(["x"], "cv.pdf"));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /submit resume/i }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("does not look like a PDF"));
    expect(screen.queryByText(/we have your resume/i)).toBeNull();
  });

  it("says the page is not available when the setting is off", () => {
    config.mockReturnValue({ data: { ...ON.data, enabled: false }, isLoading: false, isError: false });
    render(<NoRelevantJobPage />);
    expect(screen.getByText("Page not available")).toBeTruthy();
    expect(screen.queryByTestId("pool-resume-input")).toBeNull();
  });

  it("reads a failed settings request as not available, never as on", () => {
    config.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<NoRelevantJobPage />);
    expect(screen.getByText("Page not available")).toBeTruthy();
  });
});

describe("Open Jobs link", () => {
  it("links to the page only while it is on", () => {
    const { container, rerender } = render(<NoRelevantJobLink />);
    expect(screen.getByRole("link", { name: /share your resume/i }).getAttribute("href")).toBe("/open-jobs/no-relevant-job");
    config.mockReturnValue({ data: { ...ON.data, enabled: false }, isLoading: false, isError: false });
    rerender(<NoRelevantJobLink />);
    expect(container.textContent).toBe("");
    config.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    rerender(<NoRelevantJobLink />);
    expect(container.textContent).toBe("");
  });
});
