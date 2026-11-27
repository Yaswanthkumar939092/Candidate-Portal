"use client";

import { useEffect, useState, Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthForm, AuthFormData } from "@/components/auth-form";
import { auth } from "@/lib/auth";
import { useAuthSettings } from "@/lib/hooks/useAuthSettings";
import { MailCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/contexts/auth-context";
import { safeRedirect } from "@/lib/careers/login-redirect";
import { surveyService } from "@/lib/services/survey";
import { frappeErrorType } from "@/lib/frappe-error";

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-0 md:p-8">
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-4 text-sm text-[#64748B]">Loading...</p>
        </div>
      </div>
    }>
      <LoginFormContent />
    </Suspense>
  );
}

/**
 * Email-OTP-only login, when the Login code request failed and email signup is on:
 * send a Signup code instead, so verify_otp activates the account and signs in (OPS-1035).
 *
 * - No account (DoesNotExistError): request_email_signup_otp creates one.
 * - Account still "Pending Verification" (a signup code was never entered):
 *   request_email_signup_otp sends a new Signup code for it. Without this the
 *   page fell through to /verify-email, which asks for a password that
 *   OTP-only portals never use.
 *
 * Branches on Frappe's exc_type, not on message text, so translated sites
 * behave the same. A PermissionError from request_otp can also mean a disabled
 * or locked account; request_email_signup_otp then refuses with a
 * PermissionError of its own and the original error is shown, so those
 * candidates still see why they cannot sign in.
 */
async function requestSignupOtpInstead(
  email: string,
  loginError: unknown,
): Promise<{ otp_log?: string; purpose?: string }> {
  const loginErrorType = frappeErrorType(loginError);
  if (loginErrorType !== "DoesNotExistError" && loginErrorType !== "PermissionError") {
    throw loginError;
  }
  try {
    return await auth.requestEmailSignupOtp({ email });
  } catch (signupError) {
    if (loginErrorType === "PermissionError" && frappeErrorType(signupError) === "PermissionError") {
      throw loginError;
    }
    throw signupError;
  }
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const { refreshProfile } = useAuth();
  const { data: settings, isLoading: isSettingsLoading, error: settingsError } = useAuthSettings();
  const [isLoading, setIsLoading] = useState(false);
  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [isPasswordless, setIsPasswordless] = useState(false);
  const [isSettingPassword, setIsSettingPassword] = useState(false);
  const [receivedOtpLog, setReceivedOtpLog] = useState<string | null>(null);
  const [receivedPurpose, setReceivedPurpose] = useState<string | null>(null);

  // Email-OTP-only sign-in: password login is off but e-mail OTP login is on.
  // The candidate gives their e-mail address and signs in with the code sent
  // to it. Without this branch the page showed "Login unavailable" even though
  // OTP login was enabled (OPS-967).
  const otpOnly =
    settings?.allow_password_login === 0 &&
    settings?.allow_email_otp_login === 1 &&
    settings?.enable_email_otp === 1;

  const campusEmail = useMemo(() => {
    if (redirectParam && redirectParam.includes("/campus-apply")) {
      const emailMatch = redirectParam.match(/[?&]email=([^&]+)/);
      if (emailMatch) {
        return decodeURIComponent(emailMatch[1]);
      }
    }
    return "";
  }, [redirectParam]);

  const handlePostLoginRouting = async () => {
    try {
      await refreshProfile();
    } catch (error) {
      console.error("Post-login profile refresh error:", error);
    }
    if (typeof window !== "undefined" && window.sessionStorage) {
      sessionStorage.setItem("showLoginToast", "true");
    }
    // Deep-link request (?redirect=) wins: the user asked for a specific page
    // before logging in, and the backend's default landing must not override.
    if (redirectParam) {
      router.push(safeRedirect(redirectParam, "/open-jobs"));
      return;
    }
    // Otherwise follow the backend: it walks the Post-Login Flow
    // (survey / job offer / onboarding / Candidate Portal Auth Settings →
    // Redirect To) and returns the resolved destination. Any failure falls
    // back to /open-jobs so a backend hiccup never traps the user on /login.
    try {
      const route = await surveyService.getPostLoginRoute();
      if (route.survey_required) {
        router.push("/survey");
        return;
      }
      router.push(route.redirect_url || "/open-jobs");
    } catch (error) {
      console.error("Post-login route lookup failed:", error);
      router.push("/open-jobs");
    }
  };

  useEffect(() => {
    if (settingsError) {
      const msg = settingsError instanceof Error ? settingsError.message : "Failed to load auth settings";
      toast.error(msg);
    }
  }, [settingsError]);

  const handleLogin = async (formData: AuthFormData) => {
    setIsLoading(true);

    try {
      if (otpOnly) {
        let response: { otp_log?: string; purpose?: string } | undefined;
        try {
          response = await auth.requestOtp({
            identifier: formData.email,
            purpose: "Login",
            identifierType: "Email",
          });
        } catch (otpError) {
          if (settings?.enable_email_signup !== 1) throw otpError;
          response = await requestSignupOtpInstead(formData.email, otpError);
        }
        setPendingOtpEmail(formData.email);
        if (response) {
          if (response.otp_log) setReceivedOtpLog(response.otp_log);
          if (response.purpose) setReceivedPurpose(response.purpose);
        }
        toast.success(`Verification code sent to ${formData.email}`);
        return;
      }

      if (isPasswordless) {
        const response = await auth.requestEmailSignupOtp({
          email: formData.email,
          mode: "verify_email",
        });
        setPendingOtpEmail(formData.email);
        if (response) {
          if (response.otp_log) setReceivedOtpLog(response.otp_log);
          if (response.purpose) setReceivedPurpose(response.purpose);
        }
        toast.success(`Verification code sent to ${formData.email}`);
        return;
      }

      await auth.signIn({
        email: formData.email,
        password: formData.password,
      });

      if (settings?.allow_email_otp_login === 1 && settings.enable_email_otp === 1) {
        const response = await auth.requestOtp({
          identifier: formData.email,
          purpose: "Login",
          identifierType: "Email",
        });
        setPendingOtpEmail(formData.email);
        if (response) {
          if (response.otp_log) setReceivedOtpLog(response.otp_log);
          if (response.purpose) setReceivedPurpose(response.purpose);
        }
        toast.success(`Verification code sent to ${formData.email}`);
        return;
      }

      await handlePostLoginRouting();
    } catch (error) {
      console.error("Login error:", error);
      const msg = error instanceof Error ? error.message : "Failed to sign in";
      if (msg.includes("Please verify your email OTP before signing in.")) {
        toast.error(msg);
        const redirectSuffix = redirectParam ? `&redirect=${encodeURIComponent(redirectParam)}` : "";
        router.push(`/verify-email?email=${encodeURIComponent(formData.email)}${redirectSuffix}`);
        return;
      }
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyLoginOtp = async () => {
    if (!pendingOtpEmail) return;

    setIsLoading(true);

    try {
      await auth.verifyOtp({
        identifier: pendingOtpEmail,
        otp,
        purpose: (receivedPurpose || (isPasswordless ? "Signup" : "Login")) as any,
        identifierType: "Email",
        otp_log: receivedOtpLog || undefined,
      });

      if (isPasswordless) {
        setIsSettingPassword(true);
        toast.success("OTP verified successfully!");
        return;
      }

      await handlePostLoginRouting();
    } catch (error) {
      console.error("OTP login error:", error);
      const msg = error instanceof Error ? error.message : "Failed to verify OTP";
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetPassword = async (formData: AuthFormData) => {
    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setIsLoading(true);

    try {
      await auth.setPassword(formData.password);
      await auth.signOut();

      setIsPasswordless(false);
      setIsSettingPassword(false);
      setPendingOtpEmail(null);
      setOtp("");
      toast.success("Password resetted successfully please login!");
    } catch (error) {
      console.error("Set password error:", error);
      const msg = error instanceof Error ? error.message : "Failed to set password";
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const resetLoginStep = () => {
    setPendingOtpEmail(null);
    setOtp("");
    setIsSettingPassword(false);
    setReceivedOtpLog(null);
    setReceivedPurpose(null);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-0 md:p-4 lg:p-8 w-full">
      {isSettingsLoading ? (
        <AuthUnavailable title="Loading login" message="Checking candidate authentication settings." />
      ) : !settings ? (
        <AuthUnavailable title="Login unavailable" message="Unable to load candidate authentication settings." />
      ) : settings?.enabled === 0 ? (
        <AuthUnavailable title="Login unavailable" message="Candidate portal authentication is disabled." />
      ) : (
        <>
          {(settings.allow_password_login === 1 || otpOnly) && (
            <AuthForm
              type="login"
              onSubmit={isSettingPassword ? handleSetPassword : pendingOtpEmail ? handleVerifyLoginOtp : handleLogin}
              isLoading={isLoading}
              loginStep={isSettingPassword ? "setPassword" : pendingOtpEmail ? "otp" : "credentials"}
              otpEmail={pendingOtpEmail || undefined}
              otpValue={otp}
              onOtpChange={setOtp}
              onBackToCredentials={resetLoginStep}
              // Sign-up needs a password, so it is not offered in OTP-only mode.
              allowSignup={settings.allow_signup === 1 && !otpOnly}
              enableEmailSignup={settings.enable_email_signup === 1}
              isPasswordless={isPasswordless}
              otpOnly={otpOnly}
              onPasswordlessToggle={setIsPasswordless}
              defaultEmail={campusEmail}
            />
          )}

          {settings.allow_password_login === 0 && !otpOnly && (
            <AuthUnavailable title="Login unavailable" message="Password login is not enabled for candidate accounts." />
          )}
        </>
      )}
    </div>
  );
}

function redirectToDashboard(redirectTo?: string) {
  const landingRoutes: Record<string, string> = {
    home: "/dashboard",
    open_jobs: "/open-jobs",
    my_jobs: "/my-jobs",
    action_center: "/action-center",
    documents: "/documents",
    candidate_dashboard: "/dashboard",
  };
  const target = redirectTo ? (landingRoutes[redirectTo] || "/dashboard") : "/dashboard";
  if (typeof window !== "undefined" && window.sessionStorage) {
    sessionStorage.setItem("showLoginToast", "true");
  }
  window.location.assign(target);
}

function AuthUnavailable({ title, message }: { title: string; message: string }) {
  return (
    <div className="w-full max-w-md rounded-lg border bg-card p-6 text-center text-card-foreground shadow-sm">
      <MailCheck className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
