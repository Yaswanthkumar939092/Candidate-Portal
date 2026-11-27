import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import CareersHomePage from "@/app/(public)/page";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/hooks/usePublicOpenings", () => ({ usePublicOpenings: () => ({ data: [] }) }));
// Every promo section switched off (as on PAPL UAT) â†’ the built-in fallback shows.
vi.mock("@/components/home/home-promo", () => ({
  HomePromo: ({ fallback }: { fallback: React.ReactNode }) => <>{fallback}</>,
}));

describe("public careers home", () => {
  it("shows the Hybrowlabs fallback copy, no earlier customer branding", () => {
    const { container } = render(<CareersHomePage />);
    expect(screen.getByRole("heading", { name: "Why Hybrowlabs" })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/physics\s*wallah|learner/i);
    // The rest of the page is unchanged.
    // AI Resume / Job Match is not implemented yet, so it is hidden (OPS-1018).
    expect(screen.queryByText("AI Resume / Job Match")).not.toBeInTheDocument();
    expect(screen.getByText("All Open Jobs")).toBeInTheDocument();
  });
});
