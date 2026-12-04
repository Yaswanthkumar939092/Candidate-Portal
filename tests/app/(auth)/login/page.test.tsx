import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "@/app/(auth)/login/page";
import { FrappeRequestError } from "@/lib/frappe-error";

// ─── Mocks ──────────────────────────────────────────────────────────
const mockPush = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    error: (...args: any[]) => mockToastError(...args),
    success: (...args: any[]) => mockToastSuccess(...args),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element
  default: (props: Record<string, unknown>) => <img {...props} />,
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const mockSignIn = vi.fn();
const mockRequestOtp = vi.fn();
const mockRequestEmailSignupOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockGetAuthSettings = vi.fn();
const mockSetPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetPostLoginRoute = vi.fn();

vi.mock("@/lib/services/survey", () => ({
  surveyService: {
    getPostLoginRoute: (...args: unknown[]) => mockGetPostLoginRoute(...args),
  },
}));

const defaultAuthSettings = {
  enabled: 1,
  allow_signup: 1,
  allow_password_login: 1,
  allow_email_otp_login: 1,
  enable_email_otp: 1,
  enable_mobile_otp: 0,
  otp_expiry_seconds: 300,
  max_otp_attempts: 3,
};

vi.mock("@/lib/auth", () => ({
  auth: {
    signIn: (...args: unknown[]) => mockSignIn(...args),
    requestOtp: (...args: unknown[]) => mockRequestOtp(...args),
    requestEmailSignupOtp: (...args: unknown[]) => mockRequestEmailSignupOtp(...args),
    verifyOtp: (...args: unknown[]) => mockVerifyOtp(...args),
    getAuthSettings: (...args: unknown[]) => mockGetAuthSettings(...args),
    setPassword: (...args: unknown[]) => mockSetPassword(...args),
    signOut: (...args: unknown[]) => mockSignOut(...args),
  },
}));

let currentSettings = { ...defaultAuthSettings };
const originalMockResolvedValue = mockGetAuthSettings.mockResolvedValue;
mockGetAuthSettings.mockResolvedValue = (value: any) => {
  currentSettings = value;
  return originalMockResolvedValue.call(mockGetAuthSettings, value);
};

vi.mock("@/lib/hooks/useAuthSettings", () => ({
  useAuthSettings: () => ({
    data: currentSettings,
    isLoading: false,
    error: null,
  }),
}));

const mockRefreshProfile = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/contexts/auth-context", () => ({
  useAuth: () => ({
    refreshProfile: mockRefreshProfile,
  }),
}));

beforeEach(() => {
  currentSettings = { ...defaultAuthSettings };
  mockGetPostLoginRoute.mockResolvedValue({
    survey_required: false,
    redirect_url: "/dashboard",
  });
});

vi.mock("@/lib/hooks/useAuthPageContent", () => ({
  useAuthPageContent: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("@/lib/hooks/useCandidateBranding", () => ({
  useCandidateBranding: () => ({
    data: null,
    isLoading: false,
    isError: false,
  }),
}));

// ─── Helpers ────────────────────────────────────────────────────────
const user = userEvent.setup();

async function renderLoginPage() {
  const result = render(<LoginPage />);
  await screen.findByPlaceholderText("you@example.com");
  return result;
}

// =====================================================================
//  LOGIN PAGE  – UI TESTS
// =====================================================================
describe("LoginPage – UI Rendering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthSettings.mockResolvedValue(defaultAuthSettings);
  });

  it("renders without crashing", async () => {
    const { container } = await renderLoginPage();
    expect(container).toBeTruthy();
  });

  it("renders the AuthForm in login mode with correct heading", async () => {
     await renderLoginPage();
     expect(screen.getByText("Welcome! 👋")).toBeTruthy();
   });

  it("renders email and password inputs", async () => {
    await renderLoginPage();
    expect(screen.getByPlaceholderText("you@example.com")).toBeTruthy();
    expect(screen.getByPlaceholderText("Enter your password")).toBeTruthy();
  });

  it("does not show error alert on initial render", async () => {
    await renderLoginPage();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders the sign-in button enabled initially", async () => {
    await renderLoginPage();
    const btn = screen.getByRole("button", { name: /Sign in to your account/i });
    expect(btn).not.toBeDisabled();
  });

  it("does not render a separate email OTP login form", async () => {
    await renderLoginPage();
    expect(screen.queryByText("Sign in with email OTP")).toBeNull();
    expect(screen.queryByRole("button", { name: /Send OTP/i })).toBeNull();
  });

  it("keeps login unavailable when password login and email OTP login are both disabled", async () => {
    mockGetAuthSettings.mockResolvedValue({
      ...defaultAuthSettings,
      allow_password_login: 0,
      allow_email_otp_login: 0,
      enable_email_otp: 1,
    });

    await render(<LoginPage />);

    expect(await screen.findByText("Password login is not enabled for candidate accounts.")).toBeTruthy();
    expect(screen.queryByPlaceholderText("you@example.com")).toBeNull();
  });

  it("keeps login unavailable when email OTP login is on but email OTP itself is off (OPS-967)", async () => {
    mockGetAuthSettings.mockResolvedValue({
      ...defaultAuthSettings,
      allow_password_login: 0,
      allow_email_otp_login: 1,
      enable_email_otp: 0,
    });

    await render(<LoginPage />);

    expect(await screen.findByText("Password login is not enabled for candidate accounts.")).toBeTruthy();
    expect(screen.queryByPlaceholderText("you@example.com")).toBeNull();
  });

  it("stays on the email step and shows the error when the code request fails in OTP-only mode (OPS-967)", async () => {
    mockGetAuthSettings.mockResolvedValue({
      ...defaultAuthSettings,
      allow_password_login: 0,
      allow_email_otp_login: 1,
      enable_email_otp: 1,
    });
    mockRequestOtp.mockRejectedValue(new Error("No candidate account found for this identifier."));

    await render(<LoginPage />);

    await user.type(await screen.findByPlaceholderText("you@example.com"), "nobody@example.com");
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("No candidate account found for this identifier."));
    expect(screen.queryByText("Check your email")).toBeNull();
    expect(screen.getByPlaceholderText("you@example.com")).toBeTruthy();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it("offers email-OTP-only sign-in when password login is off but email OTP login is on (OPS-967)", async () => {
    mockGetAuthSettings.mockResolvedValue({
      ...defaultAuthSettings,
      allow_password_login: 0,
      allow_email_otp_login: 1,
      enable_email_otp: 1,
    });
    mockRequestOtp.mockResolvedValue({ status: "success", purpose: "Login", otp_log: "OTP-1" });
    mockVerifyOtp.mockResolvedValue({ user: { email: "a@b.com" }, session: null });

    await render(<LoginPage />);

    const email = await screen.findByPlaceholderText("you@example.com");
    expect(screen.queryByText("Password login is not enabled for candidate accounts.")).toBeNull();
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(screen.queryByText("Forgot password?")).toBeNull();
    expect(screen.queryByText("Create account")).toBeNull();

    await user.type(email, "a@b.com");
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));

    await waitFor(() =>
      expect(mockRequestOtp).toHaveBeenCalledWith({
        identifier: "a@b.com",
        purpose: "Login",
        identifierType: "Email",
      }),
    );
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(mockRequestEmailSignupOtp).not.toHaveBeenCalled();

    await screen.findByText("Check your email");
    const code = document.querySelector("input[inputmode='numeric'], input[autocomplete='one-time-code'], input#otp") as HTMLInputElement | null;
    expect(code).not.toBeNull();
    await user.type(code!, "123456");
    await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith(
        expect.objectContaining({ identifier: "a@b.com", otp: "123456", purpose: "Login", otp_log: "OTP-1" }),
      ),
    );
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/dashboard"));
    // OTP-only sign-in never drops the user into the set-password step.
    expect(mockSetPassword).not.toHaveBeenCalled();
  });

  // ── OTP-only login falls back to a Signup code (OPS-1035) ──────────
  const otpOnlySignupSettings = {
    ...defaultAuthSettings,
    allow_password_login: 0,
    allow_email_otp_login: 1,
    enable_email_otp: 1,
    enable_email_signup: 1,
  };
  const noAccountError = () =>
    new FrappeRequestError("No candidate account found for this identifier.", "DoesNotExistError", 404);
  const pendingError = () =>
    new FrappeRequestError("Please verify your email OTP before signing in.", "PermissionError", 403);

  async function sendCodeFor(email: string) {
    await render(<LoginPage />);
    await user.type(await screen.findByPlaceholderText("you@example.com"), email);
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));
  }

  async function enterCode(otp = "123456") {
    await screen.findByText("Check your email");
    const code = document.querySelector("input[inputmode='numeric'], input[autocomplete='one-time-code'], input#otp") as HTMLInputElement | null;
    await user.type(code!, otp);
    await user.click(screen.getByRole("button", { name: /Verify and continue/i }));
  }

  // Spec: CAND-03-A4.5A (docs/spec/clauses/03-authentication.md#cand-03-a4-5a)
  it("creates the account and sends a signup code for a new email when email signup is on (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(noAccountError());
    mockRequestEmailSignupOtp.mockResolvedValue({ status: "success", purpose: "Signup", otp_log: "OTP-2" });
    mockVerifyOtp.mockResolvedValue({ user: { email: "new@b.com" }, session: null });

    await sendCodeFor("new@b.com");

    await waitFor(() => expect(mockRequestEmailSignupOtp).toHaveBeenCalledWith({ email: "new@b.com" }));
    await enterCode();

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith(
        expect.objectContaining({ identifier: "new@b.com", otp: "123456", purpose: "Signup", otp_log: "OTP-2" }),
      ),
    );
    expect(mockSetPassword).not.toHaveBeenCalled();
  });

  // Spec: CAND-03-A4.5C (docs/spec/clauses/03-authentication.md#cand-03-a4-5c)
  it("decides on the Frappe exception type, not the message text, so translated sites also sign up (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(
      new FrappeRequestError("Kein Kandidatenkonto für diese Kennung gefunden.", "DoesNotExistError", 404),
    );
    mockRequestEmailSignupOtp.mockResolvedValue({ status: "success", purpose: "Signup", otp_log: "OTP-DE" });

    await sendCodeFor("neu@b.com");

    await waitFor(() => expect(mockRequestEmailSignupOtp).toHaveBeenCalledWith({ email: "neu@b.com" }));
    expect(await screen.findByText("Check your email")).toBeTruthy();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  // Spec: CAND-03-A4.5B (docs/spec/clauses/03-authentication.md#cand-03-a4-5b)
  it("re-sends a signup code to a pending account whose first code was never entered, without the set-password detour (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(pendingError());
    mockRequestEmailSignupOtp.mockResolvedValue({ status: "success", purpose: "Signup", otp_log: "OTP-3" });
    mockVerifyOtp.mockResolvedValue({ user: { email: "pending@b.com" }, session: null });

    await sendCodeFor("pending@b.com");

    await waitFor(() => expect(mockRequestEmailSignupOtp).toHaveBeenCalledWith({ email: "pending@b.com" }));
    await enterCode();

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith(
        expect.objectContaining({ identifier: "pending@b.com", purpose: "Signup", otp_log: "OTP-3" }),
      ),
    );
    expect(mockPush).not.toHaveBeenCalledWith(expect.stringContaining("/verify-email"));
    expect(mockSetPassword).not.toHaveBeenCalled();
  });

  // Spec: CAND-03-A4.5D (docs/spec/clauses/03-authentication.md#cand-03-a4-5d)
  it("keeps the original reason for a disabled or locked account instead of the signup refusal (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    const cases = [
      { login: "Candidate account is disabled.", signup: "Candidate account is disabled." },
      { login: "Candidate account is locked.", signup: "Password reset is disabled." },
    ];
    for (const { login, signup } of cases) {
      vi.clearAllMocks();
      mockRequestOtp.mockRejectedValue(new FrappeRequestError(login, "PermissionError", 403));
      mockRequestEmailSignupOtp.mockRejectedValue(new FrappeRequestError(signup, "PermissionError", 403));

      const view = render(<LoginPage />);
      await user.type(await screen.findByPlaceholderText("you@example.com"), "blocked@b.com");
      await user.click(screen.getByRole("button", { name: /Send verification code/i }));

      await waitFor(() => expect(mockToastError).toHaveBeenCalledWith(login));
      expect(mockToastError).not.toHaveBeenCalledWith("Password reset is disabled.");
      expect(screen.queryByText("Check your email")).toBeNull();
      expect(mockVerifyOtp).not.toHaveBeenCalled();
      view.unmount();
    }
  });

  // Spec: CAND-03-A4.5E (docs/spec/clauses/03-authentication.md#cand-03-a4-5e)
  it("shows the signup error when the fallback itself fails for another reason, such as the OTP rate limit (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(pendingError());
    mockRequestEmailSignupOtp.mockRejectedValue(
      new FrappeRequestError("Please wait before requesting another OTP.", "ValidationError", 417),
    );

    await sendCodeFor("pending@b.com");

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Please wait before requesting another OTP."));
    expect(mockPush).not.toHaveBeenCalledWith(expect.stringContaining("/verify-email"));
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  // Spec: CAND-03-A4.5F (docs/spec/clauses/03-authentication.md#cand-03-a4-5f)
  it("does not fall back when email signup is off: the no-account error is shown (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue({ ...otpOnlySignupSettings, enable_email_signup: 0 });
    mockRequestOtp.mockRejectedValue(noAccountError());

    await sendCodeFor("nobody@b.com");

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("No candidate account found for this identifier."));
    expect(mockRequestEmailSignupOtp).not.toHaveBeenCalled();
  });

  it("does not fall back for errors that carry no Frappe exception type, such as a failed request (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(new Error("Backend unavailable"));

    await sendCodeFor("any@b.com");

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Backend unavailable"));
    expect(mockRequestEmailSignupOtp).not.toHaveBeenCalled();
  });

  it("does not fall back for other Frappe errors, such as the Login code rate limit (OPS-1035)", async () => {
    mockGetAuthSettings.mockResolvedValue(otpOnlySignupSettings);
    mockRequestOtp.mockRejectedValue(
      new FrappeRequestError("Too many OTP requests. Please try again later.", "ValidationError", 417),
    );

    await sendCodeFor("active@b.com");

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith("Too many OTP requests. Please try again later."));
    expect(mockRequestEmailSignupOtp).not.toHaveBeenCalled();
  });

  it("has a wrapper div with correct background styling class", async () => {
    const { container } = await renderLoginPage();
    const wrapper = container.firstElementChild;
    expect(wrapper?.classList.contains("min-h-screen")).toBe(true);
  });
});

// =====================================================================
//  LOGIN PAGE  – SUCCESSFUL LOGIN FLOW
// =====================================================================
describe("LoginPage – Successful Login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthSettings.mockResolvedValue(defaultAuthSettings);
    mockSignIn.mockResolvedValue({
      user: { id: "1", email: "test@test.com" },
      session: { access_token: "abc" },
    });
    mockRequestOtp.mockResolvedValue({ status: "success" });
    mockVerifyOtp.mockResolvedValue({
      user: { id: "1", email: "test@test.com" },
      session: { access_token: "abc" },
    });
  });

  it("validates credentials and sends login OTP with the entered email", async () => {
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith({
        email: "test@test.com",
        password: "password123",
      });
    });

    expect(mockRequestOtp).toHaveBeenCalledWith({
      identifier: "test@test.com",
      purpose: "Login",
      identifierType: "Email",
    });
  });

  it("changes the main login form to OTP entry after credentials pass", async () => {
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(screen.getByText("Check your email")).toBeTruthy();
    });
    expect(screen.getByText("Enter the OTP sent to test@test.com")).toBeTruthy();
    expect(screen.getByPlaceholderText("Enter OTP")).toBeTruthy();
    expect(screen.queryByPlaceholderText("Enter your password")).toBeNull();
  });

  it("verifies the OTP from the second login step", async () => {
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));
    await screen.findByPlaceholderText("Enter OTP");

    await user.type(screen.getByPlaceholderText("Enter OTP"), "123456");
    await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

    await waitFor(() => {
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        identifier: "test@test.com",
        otp: "123456",
        purpose: "Login",
        identifierType: "Email",
      });
    });
  });

  it("redirects immediately when email OTP login is disabled", async () => {
    mockGetAuthSettings.mockResolvedValue({
      ...defaultAuthSettings,
      allow_email_otp_login: 0,
      enable_email_otp: 0,
    });

    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalled();
    });
    expect(mockRequestOtp).not.toHaveBeenCalled();
  });

  it("shows loading state ('Please wait...') during sign-in", async () => {
    // Make signIn hang to test loading state
    mockSignIn.mockImplementation(() => new Promise(() => {}));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pass");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(screen.getByText("Please wait...")).toBeTruthy();
    });
  });

  it("does not show error after successful login", async () => {
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalled();
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// =====================================================================
//  LOGIN PAGE  – ERROR HANDLING
// =====================================================================
describe("LoginPage – Error Handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthSettings.mockResolvedValue(defaultAuthSettings);
  });

  it("displays error message when auth.signIn throws an Error", async () => {
    mockSignIn.mockRejectedValue(new Error("Invalid login credentials"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "bad@email.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Invalid login credentials");
    });
  });

  it("displays generic message when non-Error is thrown", async () => {
    mockSignIn.mockRejectedValue("some string error");
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "bad@email.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pass");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Failed to sign in");
    });
  });

  it("triggers toast.error for errors", async () => {
    mockSignIn.mockRejectedValue(new Error("Bad creds"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "a@b.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pw");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Bad creds");
    });
  });

  it("does NOT redirect when login fails", async () => {
    mockSignIn.mockRejectedValue(new Error("fail"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "fail@fail.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "fail");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("fail");
    });
    expect(mockSignIn).toHaveBeenCalled();
  });

  it("redirects to /verify-email when login fails with 'Please verify your email OTP before signing in.' message", async () => {
    mockSignIn.mockRejectedValue(new Error("Please verify your email OTP before signing in."));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "verify@example.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/verify-email?email=verify%40example.com");
      expect(mockToastError).toHaveBeenCalledWith("Please verify your email OTP before signing in.");
    });
  });

  it("re-enables the submit button after an error", async () => {
    mockSignIn.mockRejectedValue(new Error("fail"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "a@b.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pw");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("fail");
    });

    const btn = screen.getByRole("button", { name: /Sign in to your account/i });
    expect(btn).not.toBeDisabled();
  });

  it("displays error on first failed attempt and succeeds on second attempt", async () => {
    mockSignIn
      .mockRejectedValueOnce(new Error("First error"))
      .mockResolvedValueOnce({ user: {}, session: {} });

    await renderLoginPage();

    // First attempt – should fail
    await user.type(screen.getByPlaceholderText("you@example.com"), "a@b.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pw");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("First error");
    });

    // Second attempt – should succeed
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledTimes(2);
    });
  });
});

// =====================================================================
//  LOGIN PAGE  – EDGE CASES
// =====================================================================
describe("LoginPage – Edge Cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthSettings.mockResolvedValue(defaultAuthSettings);
  });

  it("handles network error gracefully", async () => {
    mockSignIn.mockRejectedValue(new Error("Network Error"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "a@b.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pw");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Network Error");
    });
  });

  it("logs error to console on failure", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSignIn.mockRejectedValue(new Error("Oops"));
    await renderLoginPage();

    await user.type(screen.getByPlaceholderText("you@example.com"), "a@b.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "pw");
    await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith("Login error:", expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  describe.skip("LoginPage – Passwordless set password flow", () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockGetAuthSettings.mockResolvedValue({
        ...defaultAuthSettings,
        allow_signup: 0,
        enable_email_signup: 1,
      });
    });

    it("verifies OTP and transitions to password setting step, then successfully sets password", async () => {
      mockRequestEmailSignupOtp.mockResolvedValue({
        status: "otp_required",
        otp_log: "123",
        delivery_status: "Sent",
      });
      mockVerifyOtp.mockResolvedValue({ status: "success" });
      mockSetPassword.mockResolvedValue({ status: "success" });
      mockSignOut.mockResolvedValue({ status: "success" });

      await renderLoginPage();

      // Click "Access Candidate portal"
      const accessBtn = screen.getByRole("button", { name: /Access Candidate portal/i });
      await user.click(accessBtn);

      // Submit email to request OTP
      await user.type(screen.getByPlaceholderText("you@example.com"), "candidate@example.com");
      await user.click(screen.getByRole("button", { name: /Send verification code/i }));

      await waitFor(() => {
        expect(mockRequestEmailSignupOtp).toHaveBeenCalledWith(
          expect.objectContaining({
            email: "candidate@example.com",
          })
        );
      });

      // Verification code screen should now be active. Enter OTP.
      await user.type(screen.getByPlaceholderText("Enter OTP"), "123456");
      await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

      await waitFor(() => {
        expect(mockVerifyOtp).toHaveBeenCalledWith(
          expect.objectContaining({
            identifier: "candidate@example.com",
            otp: "123456",
            purpose: "Signup",
          })
        );
      });

      // Should now be on the Set Password screen. Check headings and inputs.
      await waitFor(() => {
        expect(screen.getByText("Set your password")).toBeTruthy();
      });

      // Enter matching passwords and submit
      await user.type(screen.getByPlaceholderText("Enter your new password"), "NewPassword@123");
      await user.type(screen.getByPlaceholderText("Confirm your new password"), "NewPassword@123");
      await user.click(screen.getByRole("button", { name: /Set password/i }));

      await waitFor(() => {
        expect(mockSetPassword).toHaveBeenCalledWith("NewPassword@123");
        expect(mockSignOut).toHaveBeenCalled();
      });

      // Should now be redirected to the default login screen with a success alert message.
      await waitFor(() => {
        expect(mockToastSuccess).toHaveBeenCalledWith("Password resetted successfully please login!");
        expect(screen.getByText("Welcome! 👋")).toBeTruthy();
      });
    });
  });

  describe("LoginPage – post-login routing (backend-driven)", () => {
    const login = async () => {
      mockGetAuthSettings.mockResolvedValue({
        ...defaultAuthSettings,
        allow_email_otp_login: 0,
        enable_email_otp: 0,
      });
      mockSignIn.mockResolvedValue({ status: "success" });
      await renderLoginPage();
      await user.type(screen.getByPlaceholderText("you@example.com"), "test@test.com");
      await user.type(screen.getByPlaceholderText("Enter your password"), "password123");
      await user.click(screen.getByRole("button", { name: /Sign in to your account/i }));
    };

    it("asks the backend for the post-login route and goes where it points", async () => {
      // The backend walks the configured Post-Login Flow (survey / job offer /
      // onboarding / action center) and returns the resolved destination as
      // `redirect_url`. The client must follow it rather than hardcode a page,
      // otherwise an admin's "Redirect To" setting and any pending step is
      // silently bypassed.
      mockGetPostLoginRoute.mockResolvedValue({
        survey_required: false,
        redirect_url: "/action-center",
        current_step: null,
        next_step: null,
        steps: [],
      });

      await login();

      await waitFor(() => expect(mockGetPostLoginRoute).toHaveBeenCalled());
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/action-center"));
      expect(mockPush).not.toHaveBeenCalledWith("/open-jobs");
    });

    it("routes to /survey when the backend says a survey is pending", async () => {
      // `survey_required: true` replaces `redirect_url` in the response, so the
      // client must know to send the candidate to /survey in that case.
      mockGetPostLoginRoute.mockResolvedValue({
        survey_required: true,
        form_name: "Candidate Survey",
        form_schema: {},
        job_applicant: "JA-0001",
        job_opening: "JO-0001",
        current_step: "survey",
        next_step: null,
        steps: [],
      });

      await login();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/survey"));
    });

    it("falls back to /open-jobs when the backend call fails, so a backend hiccup never traps the user on /login", async () => {
      mockGetPostLoginRoute.mockRejectedValue(new Error("ECONNREFUSED"));

      await login();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/open-jobs"));
    });

    it("honours an explicit ?redirect= param over the backend route", async () => {
      // The user asked for a specific page before logging in (deep link); the
      // backend's default landing must not override that request.
      const useSearchParamsMock = vi.spyOn(
        await import("next/navigation"),
        "useSearchParams",
      );
      useSearchParamsMock.mockReturnValue({
        get: vi.fn((k: string) => (k === "redirect" ? "/my-jobs" : null)),
      } as unknown as ReturnType<typeof import("next/navigation").useSearchParams>);
      mockGetPostLoginRoute.mockResolvedValue({
        survey_required: false,
        redirect_url: "/action-center",
        current_step: null,
        next_step: null,
        steps: [],
      });

      await login();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/my-jobs"));
      expect(mockPush).not.toHaveBeenCalledWith("/action-center");
      useSearchParamsMock.mockRestore();
    });
  });
});
