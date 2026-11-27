import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import CareersHomePage from "@/app/(public)/page";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/hooks/usePublicOpenings", () => ({ usePublicOpenings: () => ({ data: [] }) }));
// Every promo section switched off (as on PAPL UAT) → the built-in fallback shows.
vi.mock("@/components/home/home-promo", () => ({
  HomePromo: ({ fallback }: { fallback: React.ReactNode }) => <>{fallback}</>,
}));

describe("public careers home", () => {
  it("shows the Hybrowlabs fallback copy, no earlier customer branding", () => {
    const { container } = render(<CareersHomePage />);
    expect(screen.getByRole("heading", { name: "Why Hybrowlabs" })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/physics\s*wallah|learner/i);
    // The rest of the page is unchanged.
    expect(screen.getByText("All Open Jobs")).toBeInTheDocument();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("hides the AI Resume / Job Match card unless NEXT_PUBLIC_ENABLE_SMART_MATCH is true", () => {
    render(<CareersHomePage />);
    expect(screen.queryByText("AI Resume / Job Match")).not.toBeInTheDocument();
  });

  it("shows the AI Resume / Job Match card when the flag is on", () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SMART_MATCH", "true");
    render(<CareersHomePage />);
    expect(screen.getByText("AI Resume / Job Match")).toBeInTheDocument();
  });
  // Spec: CAND-01-A1.5A (docs/spec/clauses/01-overview-routing-and-session.md#cand-01-a1-5a)
  it("lays the cards out in one column when only All Open Jobs shows, two when the AI card is on too (OPS-1018)", () => {
    const { unmount } = render(<CareersHomePage />);
    const grid = screen.getByText("All Open Jobs").closest("section")!;
    expect(grid.className).not.toContain("md:grid-cols-2");
    expect(grid.querySelectorAll("a")).toHaveLength(1);
    unmount();

    vi.stubEnv("NEXT_PUBLIC_ENABLE_SMART_MATCH", "true");
    render(<CareersHomePage />);
    const twoUp = screen.getByText("All Open Jobs").closest("section")!;
    expect(twoUp.className).toContain("md:grid-cols-2");
    expect(twoUp.querySelectorAll("a")).toHaveLength(2);
  });
});
