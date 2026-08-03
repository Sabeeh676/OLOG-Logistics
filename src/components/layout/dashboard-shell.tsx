"use client";

import { useState } from "react";
import type { SessionUser } from "@/lib/auth/types";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { DashboardSidebar } from "@/components/layout/dashboard-sidebar";
import { ModuleRouteGuard } from "@/components/layout/module-route-guard";
import { NotificationsProvider } from "@/components/layout/notifications-context";
import { cn } from "@/lib/utils";

type DashboardShellProps = {
  user: SessionUser;
  children: React.ReactNode;
};

export function DashboardShell({ user, children }: DashboardShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <NotificationsProvider>
      <div className="flex min-h-screen bg-canvas">
        <ModuleRouteGuard user={user} />
        {/* Desktop sidebar */}
        <div className="hidden lg:block">
          <div className="fixed inset-y-0 left-0 z-20 w-64">
            <DashboardSidebar user={user} />
          </div>
        </div>

        {/* Mobile sidebar overlay */}
        {mobileNavOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-navy/60 backdrop-blur-sm lg:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden
            />
            <div className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden">
              <DashboardSidebar
                user={user}
                onNavigate={() => setMobileNavOpen(false)}
              />
            </div>
          </>
        )}

        <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
          <DashboardHeader
            user={user}
            onMenuClick={() => setMobileNavOpen(true)}
          />
          <main className={cn("flex-1 p-4 sm:p-6 lg:p-8")}>{children}</main>
        </div>
      </div>
    </NotificationsProvider>
  );
}
