"use client";

import { Bell, Building2, ChevronDown, LogOut, Menu, User } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MOCK_TENANTS } from "@/lib/auth/constants";
import { isClientProductionDeploy } from "@/lib/env/client-production";
import { ROLE_LABELS, type SessionUser } from "@/lib/auth/types";
import { NotificationPanel } from "@/components/layout/notification-panel";
import { useSharedNotifications } from "@/components/layout/notifications-context";
import { useLogout } from "@/hooks/use-logout";
import { cn } from "@/lib/utils";

type DashboardHeaderProps = {
  user: SessionUser;
  onMenuClick?: () => void;
};

export function DashboardHeader({ user, onMenuClick }: DashboardHeaderProps) {
  const { logout, isLoggingOut } = useLogout();
  const [profileOpen, setProfileOpen] = useState(false);
  const [tenantOpen, setTenantOpen] = useState(false);
  const {
    open: notificationsOpen,
    setOpen: setNotificationsOpen,
    unreadCount,
    refreshUnreadCount,
  } = useSharedNotifications();

  const activeTenant =
    user.tenantName ??
    (!isClientProductionDeploy()
      ? MOCK_TENANTS.find((t) => t.id === user.tenantId)?.name
      : null) ??
    "Global (System)";

  const showDevTenantSwitcher =
    !isClientProductionDeploy() && user.role === "SYSTEM_ADMIN";

  async function handleLogout() {
    setProfileOpen(false);
    await logout();
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-navy px-3 text-navy-foreground shadow-sm sm:px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-navy-muted hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold lg:text-base">
            Workforce Command Center
          </h1>
          <p className="hidden text-xs text-white/50 sm:block">
            Multi-tenant operations dashboard
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Tenant switcher — icon only on mobile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              if (!showDevTenantSwitcher) return;
              setTenantOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-navy-muted/50 px-2.5 transition-colors hover:border-orange/40 hover:bg-navy-muted sm:px-3"
            aria-label={`Active tenant: ${activeTenant}`}
          >
            <Building2 className="h-4 w-4 shrink-0 text-orange" />
            <span className="hidden max-w-[120px] truncate text-xs font-medium md:inline lg:max-w-[140px] sm:text-sm">
              {activeTenant}
            </span>
            {showDevTenantSwitcher ? (
              <ChevronDown className="hidden h-4 w-4 text-white/50 sm:inline" />
            ) : null}
          </button>

          {showDevTenantSwitcher && tenantOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setTenantOpen(false)}
                aria-hidden
              />
              <div className="fixed right-3 top-[4.25rem] z-[60] w-[min(calc(100vw-1.5rem),16rem)] rounded-lg border border-border bg-white py-1 shadow-lg sm:absolute sm:right-0 sm:top-full sm:mt-2">
                <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Switch Tenant (Placeholder)
                </p>
                {MOCK_TENANTS.map((tenant) => (
                  <button
                    key={tenant.id}
                    type="button"
                    disabled={user.role !== "SYSTEM_ADMIN" && user.tenantId !== tenant.id}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors",
                      tenant.id === user.tenantId
                        ? "bg-orange/10 font-medium text-orange"
                        : "text-foreground hover:bg-muted",
                      user.role !== "SYSTEM_ADMIN" &&
                        user.tenantId !== tenant.id &&
                        "cursor-not-allowed opacity-40"
                    )}
                    onClick={() => setTenantOpen(false)}
                  >
                    <Building2 className="h-4 w-4 shrink-0" />
                    {tenant.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-navy-muted hover:text-white"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            onClick={() => {
              setNotificationsOpen((v) => !v);
              setProfileOpen(false);
              setTenantOpen(false);
            }}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange px-1 text-[10px] font-bold text-orange-foreground">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </button>

          <NotificationPanel
            open={notificationsOpen}
            onClose={() => {
              setNotificationsOpen(false);
              void refreshUnreadCount();
            }}
            onUpdated={refreshUnreadCount}
          />
        </div>

        {/* Sign out — visible on all screen sizes */}
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-navy-muted/50 px-2.5 text-xs font-medium text-white/90 transition-colors hover:border-orange/40 hover:bg-navy-muted hover:text-white disabled:opacity-60"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">
            {isLoggingOut ? "Signing out…" : "Sign Out"}
          </span>
        </button>

        {/* Profile menu — desktop */}
        <div className="relative hidden lg:block">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setTenantOpen(false);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-navy-muted/50 px-3 py-1.5 transition-colors hover:border-orange/40"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange text-xs font-bold text-orange-foreground">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <span className="max-w-[120px] truncate text-sm font-medium">{user.name}</span>
            <ChevronDown className="h-4 w-4 text-white/50" />
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setProfileOpen(false)}
                aria-hidden
              />
              <div
                role="menu"
                className="absolute right-0 z-50 mt-2 w-56 rounded-lg border border-border bg-white py-1 shadow-lg"
              >
                <div className="border-b border-border px-3 py-2">
                  <p className="text-sm font-semibold text-foreground">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  <p className="mt-1 text-xs font-medium text-orange">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
                <Link
                  href="/dashboard/security"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
                  onClick={() => setProfileOpen(false)}
                >
                  <User className="h-4 w-4" />
                  Account security
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive transition-colors hover:bg-muted disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  {isLoggingOut ? "Signing out…" : "Sign Out"}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Avatar-only on mobile/tablet — opens fixed profile panel (no logout inside on small screens) */}
        <div className="relative lg:hidden">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setTenantOpen(false);
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-navy-muted/50 transition-colors hover:border-orange/40"
            aria-expanded={profileOpen}
            aria-label="User profile"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange text-xs font-bold text-orange-foreground">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </span>
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setProfileOpen(false)}
                aria-hidden
              />
              <div className="fixed right-3 top-[4.25rem] z-[60] w-[min(calc(100vw-1.5rem),14rem)] rounded-lg border border-border bg-white py-1 shadow-lg">
                <div className="border-b border-border px-3 py-2">
                  <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  <p className="mt-1 text-xs font-medium text-orange">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
                <Link
                  href="/dashboard/security"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
                  onClick={() => setProfileOpen(false)}
                >
                  <User className="h-4 w-4" />
                  Account security
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive transition-colors hover:bg-muted disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  {isLoggingOut ? "Signing out…" : "Sign Out"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
