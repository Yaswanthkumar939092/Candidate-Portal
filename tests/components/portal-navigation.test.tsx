import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render as rtlRender, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import userEvent from "@testing-library/user-event"

const mockSignOut = vi.fn()

vi.mock("@/lib/auth", () => ({
  auth: {
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}))

vi.mock("@/lib/contexts/auth-context")
vi.mock("@/lib/contexts/feature-flags")
vi.mock("@/lib/contexts/theme-context")
vi.mock("@/lib/hooks/useCandidateBranding")
vi.mock("@/lib/hooks/useApplicantStatus")
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ clear: vi.fn(), invalidateQueries: vi.fn() }),
}))

let mockPathname = "/dashboard"
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => mockPathname,
}))

vi.mock("lucide-react", async () => {
  const actual = await vi.importActual("lucide-react")
  return {
    ...actual,
    Home: () => <div data-testid="icon-home" />,
    Briefcase: () => <div data-testid="icon-briefcase" />,
    ClipboardList: () => <div data-testid="icon-clipboard" />,
    Globe: () => <div data-testid="icon-globe" />,
    ChevronDown: () => <div data-testid="icon-chevron" />,
    LogOut: () => <div data-testid="icon-logout" />,
    User: () => <div data-testid="icon-user" />,
    Settings: () => <div data-testid="icon-settings" />,
    Menu: () => <div data-testid="icon-menu" />,
    Sun: () => <div data-testid="icon-sun" />,
    Moon: () => <div data-testid="icon-moon" />,
  }
})

vi.mock("next/image", () => ({
  __esModule: true,
   
  default: (props: Record<string, unknown>) => <img {...(props as any)} />,
}))

import { PortalNavigation } from "@/components/portal/portal-navigation"
import * as authContext from "@/lib/contexts/auth-context"
import * as featureFlagsContext from "@/lib/contexts/feature-flags"
import * as themeContext from "@/lib/contexts/theme-context"
import * as candidateBrandingHook from "@/lib/hooks/useCandidateBranding"
import * as applicantStatusHook from "@/lib/hooks/useApplicantStatus"

function render(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return rtlRender(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

const mockUser = {
  id: "user-123",
  email: "test@example.com",
  user_metadata: {
    full_name: "John Doe",
    avatar_url: "https://example.com/avatar.jpg",
  },
}

const mockProfile = {
  full_name: "John Doe",
  avatar_url: "https://example.com/avatar.jpg",
  role: "candidate",
  lifecycle_stage: "onboarded",
}

const mockBranding = {
  title_prefix: "Hybrowlabs",
  app_logo: "/files/logo2.png",
}

describe("PortalNavigation", () => {
  const user = userEvent.setup()

  beforeEach(() => {
    vi.clearAllMocks()
    mockPathname = "/dashboard"

    vi.mocked(authContext.useAuth).mockReturnValue({
      user: mockUser,
      profile: mockProfile,
      isLoading: false,
      isOnboardingComplete: true,
      refreshProfile: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof authContext.useAuth>)

    vi.mocked(featureFlagsContext.useFeatureFlags).mockReturnValue({
      isEnabled: vi.fn(() => true),
      flags: {},
      isLoading: false,
      error: null,
      refreshFlags: vi.fn(),
      getFlag: vi.fn(() => true),
    })

    vi.mocked(themeContext.useTheme).mockReturnValue({
      isDark: false,
      toggleTheme: vi.fn(),
      mode: "light",
    })

    vi.mocked(candidateBrandingHook.useCandidateBranding).mockReturnValue({
      data: mockBranding,
    } as ReturnType<typeof candidateBrandingHook.useCandidateBranding>)

    vi.mocked(applicantStatusHook.useApplicantStatus).mockReturnValue({
      data: {
        success: true,
        data: {
          id: "test@example.com",
          name: "John Doe",
          status: "Accepted",
          flags: [],
          applications: [{ id: "APP-1" }, { id: "APP-2" }],
        },
      },
    } as unknown as ReturnType<typeof applicantStatusHook.useApplicantStatus>)

    mockSignOut.mockResolvedValue(undefined)
  })

  it("renders navigation header", () => {
    render(<PortalNavigation />)
    expect(screen.getByRole("banner")).toBeTruthy()
  })

  it("shows the logo first, then the company name", () => {
    render(<PortalNavigation />)
    const lockup = screen.getByTestId("brand-lockup")
    const name = screen.getByText("Hybrowlabs")
    const logo = lockup.querySelector("img")!
    expect(logo).toBeTruthy()
    expect(
      logo.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("drops the text when the logo already spells out the company name", () => {
    vi.mocked(candidateBrandingHook.useCandidateBranding).mockReturnValue({
      data: { ...mockBranding, logo_includes_company_name: true },
    } as ReturnType<typeof candidateBrandingHook.useCandidateBranding>)
    render(<PortalNavigation />)
    expect(screen.getByAltText("Hybrowlabs")).toBeTruthy()
    expect(screen.queryByText("Hybrowlabs")).toBeNull()
  })

  it("falls back to the bundled Hybrowlabs logo when the configured logo fails to load", () => {
    vi.mocked(candidateBrandingHook.useCandidateBranding).mockReturnValue({
      data: { app_logo: "/files/missing.svg" },
    } as ReturnType<typeof candidateBrandingHook.useCandidateBranding>)
    render(<PortalNavigation />)
    const logo = screen.getByAltText("Hybrowlabs")
    expect(logo.getAttribute("src")).toContain("/files/missing.svg")

    fireEvent.error(logo)

    expect(screen.getByAltText("Hybrowlabs").getAttribute("src")).toBe("/hybrowlabs-logo.svg")
  })

  it("uses the Operate title prefix over the Hybrowlabs default", () => {
    vi.mocked(candidateBrandingHook.useCandidateBranding).mockReturnValue({
      data: { title_prefix: "Acme", app_logo: "/files/logo2.png" },
    } as ReturnType<typeof candidateBrandingHook.useCandidateBranding>)
    render(<PortalNavigation />)
    expect(screen.getByText("Acme")).toBeTruthy()
    expect(screen.queryByText("Hybrowlabs")).toBeNull()
  })

  it("uses the bundled Hybrowlabs logo when no logo is configured", () => {
    vi.mocked(candidateBrandingHook.useCandidateBranding).mockReturnValue({
      data: {},
    } as ReturnType<typeof candidateBrandingHook.useCandidateBranding>)
    render(<PortalNavigation />)
    expect(screen.getByAltText("Hybrowlabs").getAttribute("src")).toBe("/hybrowlabs-logo.svg")
  })

  // Spec: CAND-04-A8.1A (docs/spec/clauses/04-dashboard.md#cand-04-a8-1a)
  it("renders every top-nav item whose feature flag is on, including Home and Action Center", () => {
    // The default mock in beforeEach returns `isEnabled: () => true`, so every
    // flag-gated nav item should render. Admins drive visibility through the
    // Candidate Portal Feature Flag doctype rows (`home`, `open_jobs`,
    // `my_jobs`, `action_center`); the nav component does not special-case
    // any of them.
    render(<PortalNavigation />)
    expect(screen.getByText("Home")).toBeTruthy()
    expect(screen.getByText("Open Jobs")).toBeTruthy()
    expect(screen.getByText("My Jobs")).toBeTruthy()
    expect(screen.getByText("Action Center")).toBeTruthy()
  })

  it("hides Action Center when the action_center flag is off, independently of Open Jobs / My Jobs", () => {
    vi.mocked(featureFlagsContext.useFeatureFlags).mockReturnValue({
      isEnabled: vi.fn((flag: string) => flag !== "action_center"),
      flags: {},
      isLoading: false,
      error: null,
      refreshFlags: vi.fn(),
      getFlag: vi.fn(() => true),
    })

    render(<PortalNavigation />)
    expect(screen.getByText("Open Jobs")).toBeTruthy()
    expect(screen.getByText("My Jobs")).toBeTruthy()
    expect(screen.queryByText("Action Center")).toBeNull()
  })

  it("hides Home when the home flag is off", () => {
    vi.mocked(featureFlagsContext.useFeatureFlags).mockReturnValue({
      isEnabled: vi.fn((flag: string) => flag !== "home"),
      flags: {},
      isLoading: false,
      error: null,
      refreshFlags: vi.fn(),
      getFlag: vi.fn(() => true),
    })

    render(<PortalNavigation />)
    expect(screen.queryByText("Home")).toBeNull()
    expect(screen.getByText("Open Jobs")).toBeTruthy()
  })

  it("points the brand lockup at /dashboard, not the first flag-gated page", () => {
    // The brand click used to go to /open-jobs, which is admin-togglable and
    // looks broken when disabled. /dashboard is the stable Home destination.
    render(<PortalNavigation />)
    const brandLink = screen.getByText("Hybrowlabs").closest("a")
    expect(brandLink?.getAttribute("href")).toBe("/dashboard")
  })

  it("renders user avatar with initials", () => {
    render(<PortalNavigation />)
    const avatar = screen.getByText("JD")
    expect(avatar).toBeTruthy()
  })

  it("displays user display name", () => {
    render(<PortalNavigation />)
    expect(screen.getByText("John Doe")).toBeTruthy()
  })

  it("displays user email", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(document.body.querySelector('[role="menu"]')).toBeTruthy()
      const email = document.body.querySelector('[role="menu"] p.text-xs')
      expect(email?.textContent).toContain("test@example.com")
    }
  })

  // it("displays language selector", () => {
  //   render(<PortalNavigation />)
  //   expect(screen.getByText("EN")).toBeTruthy()
  //   expect(screen.getByTestId("icon-globe")).toBeTruthy()
  // })

  it("renders user dropdown trigger", () => {
    render(<PortalNavigation />)
    expect(screen.getByText("John Doe")).toBeTruthy()
  })

  // Spec: CAND-04-A8.4C (docs/spec/clauses/04-dashboard.md#cand-04-a8-4c)
  it("opens user dropdown menu when clicked", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      // expect(screen.getByText("Settings")).toBeTruthy()
      expect(screen.getByText("Sign Out")).toBeTruthy()
    }
  })

  it("displays user role in dropdown", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Onboarded")).toBeTruthy()
    }
  })

  it("renders theme toggle button in dropdown", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Dark mode")).toBeTruthy()
    }
  })

  // Spec: CAND-04-A8.4E (docs/spec/clauses/04-dashboard.md#cand-04-a8-4e)
  it("calls toggleTheme when theme button clicked", async () => {
    const mockToggleTheme = vi.fn()
    vi.mocked(themeContext.useTheme).mockReturnValue({
      isDark: false,
      toggleTheme: mockToggleTheme,
      mode: "light",
    })

    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      await user.click(screen.getByText("Dark mode"))
      expect(mockToggleTheme).toHaveBeenCalled()
    }
  })

  it("brand logo links to /dashboard, so the Home destination stays stable even when Open Jobs is disabled", () => {
    render(<PortalNavigation />)
    const link = screen.getAllByRole("link").find((a) => a.querySelector("img"))
    expect(link?.getAttribute("href")).toBe("/dashboard")
  })

  it("has no Profile menu item, because the profile page calls methods the proxy denies", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Sign Out")).toBeTruthy()
      expect(screen.queryByText("Profile")).toBeNull()
    }
  })

  it.skip("renders settings link in dropdown", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Settings")).toBeTruthy()
    }
  })

  it("renders sign out button in dropdown", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Sign Out")).toBeTruthy()
    }
  })

  // Spec: CAND-04-A8.4D (docs/spec/clauses/04-dashboard.md#cand-04-a8-4d)
  it("calls signOut when Sign Out clicked", async () => {
    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      await user.click(screen.getByText("Sign Out"))
      expect(mockSignOut).toHaveBeenCalled()
    }
  })

  // Spec: CAND-04-A8.2A (docs/spec/clauses/04-dashboard.md#cand-04-a8-2a)
  it("displays live badge count for My Jobs", () => {
    render(<PortalNavigation />)
    const badges = screen.getAllByText("2")
    expect(badges.length).toBeGreaterThan(0)
  })

  // Spec: CAND-04-A8.2B (docs/spec/clauses/04-dashboard.md#cand-04-a8-2b)
  it("hides My Jobs badge when there are no applications", () => {
    vi.mocked(applicantStatusHook.useApplicantStatus).mockReturnValue({
      data: {
        success: true,
        data: {
          id: "test@example.com",
          name: "John Doe",
          status: "Open",
          flags: [],
          applications: [],
        },
      },
    } as unknown as ReturnType<typeof applicantStatusHook.useApplicantStatus>)

    render(<PortalNavigation />)
    expect(screen.queryByText("2")).toBeNull()
  })

  // Spec: CAND-04-A8.1B (docs/spec/clauses/04-dashboard.md#cand-04-a8-1b)
  it("filters nav items by feature flags", () => {
    vi.mocked(featureFlagsContext.useFeatureFlags).mockReturnValue({
      isEnabled: vi.fn((flag: string) => flag !== "action_center"),
      flags: {},
      isLoading: false,
      error: null,
      refreshFlags: vi.fn(),
      getFlag: vi.fn(() => false),
    })

    render(<PortalNavigation />)
    expect(screen.getByText("Open Jobs")).toBeTruthy()
    expect(screen.queryByText("Action Center")).toBeNull()
  })

  it("handles missing profile gracefully", () => {
    vi.mocked(authContext.useAuth).mockReturnValue({
      user: mockUser,
      profile: null,
    } as unknown as ReturnType<typeof authContext.useAuth>)

    render(<PortalNavigation />)
    expect(screen.getByText("John Doe")).toBeTruthy()
  })

  // Spec: CAND-04-A8.4A (docs/spec/clauses/04-dashboard.md#cand-04-a8-4a)
  it("displays email as fallback for display name", () => {
    vi.mocked(authContext.useAuth).mockReturnValue({
      user: { ...mockUser, user_metadata: {} },
      profile: null,
    } as unknown as ReturnType<typeof authContext.useAuth>)

    render(<PortalNavigation />)
    const namePrefix = mockUser.email.split("@")[0]
    expect(screen.getByText(namePrefix)).toBeTruthy()
  })

  it("renders mobile menu button on small screens", () => {
    render(<PortalNavigation />)
    const menuButton = screen.getByRole("button", { name: /Toggle menu/i })
    expect(menuButton).toBeTruthy()
  })

  it("applies custom className prop", () => {
    const { container } = render(<PortalNavigation className="custom-nav" />)
    expect(container.querySelector(".custom-nav")).toBeTruthy()
  })

  it("displays dark mode toggle when in dark theme", async () => {
    vi.mocked(themeContext.useTheme).mockReturnValue({
      isDark: true,
      toggleTheme: vi.fn(),
      mode: "dark",
    })

    render(<PortalNavigation />)
    const trigger = screen.getAllByRole("button").find(
      (btn) => btn.textContent?.includes("John Doe")
    )
    expect(trigger).toBeTruthy()
    if (trigger) {
      await user.click(trigger)
      expect(screen.getByText("Light mode")).toBeTruthy()
    }
  })

  it("displays avatar initials when image loads", () => {
    // Radix Avatar shows fallback (initials) in jsdom since images don't load
    render(<PortalNavigation />)
    expect(screen.getByText("JD")).toBeTruthy()
  })

  it("renders navigation icons in mobile menu", async () => {
    render(<PortalNavigation />)
    const menuBtn = screen.getByRole("button", { name: /Toggle menu/i })
    await user.click(menuBtn)
    // Icons render inside the Sheet portal
    expect(document.body.querySelector('[data-testid="icon-home"]')).toBeTruthy()
    expect(document.body.querySelector('[data-testid="icon-briefcase"]')).toBeTruthy()
    expect(document.body.querySelector('[data-testid="icon-clipboard"]')).toBeTruthy()
  })

  // Spec: CAND-04-A8.4B (docs/spec/clauses/04-dashboard.md#cand-04-a8-4b)
  it("handles user with single name", () => {
    vi.mocked(authContext.useAuth).mockReturnValue({
      user: mockUser,
      profile: { ...mockProfile, full_name: "Madonna" },
    } as unknown as ReturnType<typeof authContext.useAuth>)

    render(<PortalNavigation />)
    expect(screen.getByText("M")).toBeTruthy()
  })

  // Spec: CAND-04-A8.1C (docs/spec/clauses/04-dashboard.md#cand-04-a8-1c)
  it("hides navigation links and mobile menu when hideNavLinks is true", () => {
    render(<PortalNavigation hideNavLinks={true} />)
    expect(screen.queryByText("Home")).toBeNull()
    expect(screen.queryByText("Open Jobs")).toBeNull()
    expect(screen.queryByText("My Jobs")).toBeNull()
    expect(screen.queryByRole("button", { name: /Toggle menu/i })).toBeNull()
  })

  // Spec: CAND-04-A8.3A (docs/spec/clauses/04-dashboard.md#cand-04-a8-3a)
  it("disables brand logo redirect on /campus-apply", () => {
    mockPathname = "/campus-apply"
    render(<PortalNavigation />)
    const link = screen.getByText("Hybrowlabs").closest("a")
    expect(link).toBeNull()
  })
})
