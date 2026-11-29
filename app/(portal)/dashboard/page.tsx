"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Building2, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/contexts/auth-context";
import { EmptyState } from "@/components/shared/empty-state";
import { DpdpConsentCard } from "@/components/dashboard/dpdp-consent-card";
import { WelcomeHeader } from "@/components/dashboard/welcome-header";
import { OnboardingSnapshot } from "@/components/dashboard/onboarding-snapshot";
import { InfoCard } from "@/components/dashboard/info-card";
import { KeyContacts } from "@/components/dashboard/key-contacts";
import { JourneyCountdown } from "@/components/dashboard/journey-countdown";
import { HomePromo } from "@/components/home/home-promo";
import { DraftApplicationAlert } from "@/components/home/draft-application-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/lib/hooks/useDashboard";
import { ONBOARDING_DASHBOARD_ENABLED } from "@/lib/careers/milestone";
import type { DashboardData, DashboardKeyContact } from "@/types/dashboard";

const TOTAL_STEPS = 8;

function formatDisplayDate(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  const day = date.getDate();
  const month = date.toLocaleDateString("en-US", { month: "short" });
  const year = date.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
}

function getCompletedSteps(data: DashboardData) {
  return data?.date_of_joining ? TOTAL_STEPS : 0;
}

function getOfficeAddress(data: DashboardData) {
  const details = data?.work_location_details;

  if (!details) return "Address not available";

  return (
    details.custom_address ||
    [details.custom_office_city, details.custom_state, details.custom_country]
      .filter(Boolean)
      .join(", ") ||
    "Address not available"
  );
}

function mapContacts(contacts: DashboardKeyContact[]) {
  return contacts.map((contact) => ({
    name:
      contact.employee_name || contact.name || contact.role || contact.email,
    role: contact.role,
    email: contact.email || undefined,
    phone: contact.phone_number || undefined,
  }));
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">

      <div className="rounded-3xl border bg-card p-2 shadow-sm">
        <div className="rounded-xl p-6 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 space-y-4">
              <Skeleton className="h-7 w-44 rounded-full" />
              <Skeleton className="h-10 w-full max-w-xl" />
              <Skeleton className="h-5 w-full max-w-2xl" />
              <Skeleton className="h-5 w-3/4 max-w-xl" />
              <Skeleton className="h-11 w-44 rounded-xl" />
            </div>
            <Skeleton className="h-40 w-40 rounded-full self-center" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="space-y-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-36" />
              <Skeleton className="h-4 w-28" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        <Skeleton className="h-7 w-40" />
        <div className="rounded-xl border bg-card shadow-sm">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 px-4 py-4 sm:px-5"
            >
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-8 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DashboardErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4">
      <div className="w-full rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-semibold text-foreground">
          Unable to load dashboard
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        <Button className="mt-6" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

/**
 * Home shell rendered when the full onboarding dashboard is gated off
 * (ONBOARDING_DASHBOARD_ENABLED = false). The route previously bounced the
 * caller to /open-jobs, but Open Jobs itself is admin-togglable now: when
 * that page is also disabled the redirect loops back here or lands the
 * candidate on an empty screen. Rendering HomePromo (admin-configured copy)
 * instead keeps /dashboard a usable Home destination for the top nav and
 * brand lockup.
 */
function HomeShell({
  displayName,
  email,
}: {
  displayName: string;
  email: string;
}) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          Welcome{displayName ? `, ${displayName}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Use the top navigation to find open roles, review your applications or
          act on pending requests.
        </p>
      </div>
      {/* OPS-1110: a candidate with an application waiting in Draft is pointed to it first. */}
      <DraftApplicationAlert email={email} />
      <HomePromo />
    </div>
  );
}

export default function DashboardPage() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const {
    data: dashboardData,
    isLoading,
    isError,
    error,
    refetch,
  } = useDashboard(ONBOARDING_DASHBOARD_ENABLED ? user?.email : undefined);

  if (!ONBOARDING_DASHBOARD_ENABLED) {
    const displayName =
      profile?.full_name ||
      user?.user_metadata?.full_name ||
      user?.email?.split("@")[0] ||
      "";
    return (
      <HomeShell
        displayName={displayName}
        email={user?.email || user?.user_metadata?.email || ""}
      />
    );
  }

  const dashboardRegion = isLoading ? (
    <DashboardSkeleton />
  ) : !user?.email ? (
    <DashboardErrorState
      message="We couldn't identify your account email for  dashboard yet."
      onRetry={() => void refetch()}
    />
  ) : isError || !dashboardData ? (
    <DashboardErrorState
      message={
        error instanceof Error
          ? error.message
          : "Something went wrong while fetching your dashboard data."
      }
      onRetry={() => void refetch()}
    />
  ) : dashboardData?.dpdp_consent_required &&
    dashboardData?.dpdp_consent_submitted === false ? (
    <DpdpConsentCard
      consentUrl={dashboardData?.dpdp_consent_url}
      consentMode={dashboardData?.dpdp_consent_mode}
      appl={user?.email}
    />
  ) : dashboardData?.onboarding_status === false ? null : (
    <>
      <OnboardingSnapshot
        completedSteps={getCompletedSteps(dashboardData)}
        totalSteps={TOTAL_STEPS}
        joiningDate={dashboardData?.date_of_joining}
        dashboardPayload={dashboardData}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <InfoCard
          icon={<CalendarDays className="h-5 w-5" />}
          label="Joining Date"
          value={
            formatDisplayDate(dashboardData?.date_of_joining) ||
            " Not available"
          }
          tag={<JourneyCountdown joiningDate={dashboardData?.date_of_joining} />}
          tagVariant="brand"
        />

        <InfoCard
          icon={<MapPin className="h-5 w-5" />}
          label="Office Location"
          value={dashboardData?.work_location || "Not available"}
          subtitle={getOfficeAddress(dashboardData)}
          tag={
            dashboardData?.work_location_details?.custom_google_map_link ? (
              <a
                href={dashboardData.work_location_details.custom_google_map_link}
                target="_blank"
                rel="noreferrer"
              >
                View on Map
              </a>
            ) : undefined
          }
          tagVariant="link"
        />

        <InfoCard
          icon={<Building2 className="h-5 w-5" />}
          label="Role & Department"
          value={dashboardData?.designation || "Not assigned"}
          subtitle={dashboardData?.department || "Department not available"}
        />
      </div>

      <KeyContacts contacts={mapContacts(dashboardData?.key_contacts || [])} />
    </>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <WelcomeHeader
        name={profile?.full_name || dashboardData?.name || "User"}
        greeting="Welcome back"
      />
      {dashboardRegion}
      <HomePromo fallback={dashboardRegion ? null : <EmptyState />} />
    </div>
  );
}
