import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
const useDashboard = vi.fn();
const flag = vi.hoisted(() => ({ enabled: false }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/careers/milestone", () => ({
  get ONBOARDING_DASHBOARD_ENABLED() {
    return flag.enabled;
  },
}));
vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: () => ({ user: { email: "synth-a@example.invalid" }, profile: { full_name: "Synthetic Ay" } }),
}));
vi.mock("@/lib/hooks/useDashboard", () => ({
  useDashboard: (email?: string) => useDashboard(email),
}));
vi.mock("@/components/home/home-promo", () => ({
  HomePromo: () => <div data-testid="home-promo" />,
}));
vi.mock("@/components/home/draft-application-alert", () => ({
  DraftApplicationAlert: ({ email }: { email: string }) => <div data-testid="draft-alert">{email}</div>,
}));

import DashboardPage from "@/app/(portal)/dashboard/page";

describe("DashboardPage in milestone 1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useDashboard.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it("flag off: makes no get_dashboard request and shows the Home shell", () => {
    flag.enabled = false;
    render(<DashboardPage />);
    expect(replace).not.toHaveBeenCalled();
    const emails = useDashboard.mock.calls.map((c) => c[0]);
    expect(emails.every((e) => e === undefined)).toBe(true);
    expect(screen.getByText("Welcome, Synthetic Ay")).toBeInTheDocument();
    expect(screen.getByTestId("home-promo")).toBeInTheDocument();
  });

  // Characterization: pins current behaviour, not endorsed.
  // Spec: CAND-04-A9.7A (docs/spec/clauses/04-dashboard.md#cand-04-a9-7a)
  it("flag off: the draft alert gets the candidate e-mail and sits under the welcome text, above the promo", () => {
    flag.enabled = false;
    render(<DashboardPage />);
    const alert = screen.getByTestId("draft-alert");
    expect(alert).toHaveTextContent("synth-a@example.invalid");
    const welcome = screen.getByText("Welcome, Synthetic Ay");
    const promo = screen.getByTestId("home-promo");
    expect(welcome.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(alert.compareDocumentPosition(promo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("flag on: old behaviour, queries the dashboard and does not redirect", () => {
    flag.enabled = true;
    render(<DashboardPage />);
    expect(replace).not.toHaveBeenCalled();
    expect(useDashboard).toHaveBeenCalledWith("synth-a@example.invalid");
  });
});
