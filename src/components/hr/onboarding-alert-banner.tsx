import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { formatOnboardingStatus } from "@/lib/hr/onboarding-status";

type OnboardingAlertBannerProps = {
  status: string;
  completedCount?: number;
  requiredCount?: number;
};

export function OnboardingAlertBanner({
  status,
  completedCount,
  requiredCount,
}: OnboardingAlertBannerProps) {
  const progress =
    completedCount !== undefined && requiredCount !== undefined && requiredCount > 0
      ? `${completedCount}/${requiredCount} steps done`
      : formatOnboardingStatus(status);

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <ClipboardCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold text-amber-950">Complete your onboarding</p>
          <p className="mt-0.5 text-sm text-amber-900/90">
            Upload required documents and sign policy acknowledgments before your first
            shift. {progress}.
          </p>
        </div>
      </div>
      <Link
        href="/dashboard/my-onboarding"
        className="mt-3 inline-flex shrink-0 items-center justify-center rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 sm:mt-0"
      >
        Go to onboarding
      </Link>
    </div>
  );
}
