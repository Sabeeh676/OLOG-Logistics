"use client";

import {
  BarChart3,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CalendarOff,
  Car,
  CheckSquare,
  ClipboardList,
  ClipboardCheck,
  Clock,
  FolderLock,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Navigation,
  MessageSquare,
  Repeat,
  ScrollText,
  Settings,
  Shield,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavForUser } from "@/lib/auth/permissions";
import { ROLE_LABELS, type SessionUser } from "@/lib/auth/types";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLogout } from "@/hooks/use-logout";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  car: Car,
  "map-pin": MapPin,
  navigation: Navigation,
  "bar-chart": BarChart3,
  "scroll-text": ScrollText,
  calendar: Calendar,
  "calendar-check": CalendarCheck,
  "calendar-days": CalendarDays,
  "calendar-range": CalendarRange,
  "calendar-off": CalendarOff,
  clock: Clock,
  "clipboard-list": ClipboardList,
  "clipboard-check": ClipboardCheck,
  "folder-lock": FolderLock,
  landmark: Landmark,
  repeat: Repeat,
  "message-square": MessageSquare,
  truck: Truck,
  "check-square": CheckSquare,
  shield: Shield,
  settings: Settings,
};

type SidebarProps = {
  user: SessionUser;
  collapsed?: boolean;
  onNavigate?: () => void;
};

export function DashboardSidebar({ user, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const navItems = getNavForUser(user);
  const { logout, isLoggingOut } = useLogout();

  async function handleSignOut() {
    onNavigate?.();
    await logout();
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col bg-navy text-navy-foreground">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <Image
          src="/olog-logo.png"
          alt="OLOG Logistics"
          width={44}
          height={44}
          className="rounded-md bg-white/5 object-contain"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wide">OLOG</p>
          <p className="truncate text-[11px] uppercase tracking-widest text-white/60">
            Logistics
          </p>
        </div>
      </div>

      <div className="border-b border-white/10 px-5 py-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-white/50">
          Signed in as
        </p>
        <p className="mt-1 truncate text-sm font-semibold">{user.name}</p>
        <p className="truncate text-xs text-orange">{ROLE_LABELS[user.role]}</p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
          const isActive =
            hydrated &&
            (pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href)));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-orange text-orange-foreground shadow-sm"
                  : "text-white/75 hover:bg-navy-muted hover:text-white"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? "text-orange-foreground" : "text-white/50 group-hover:text-white"
                )}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-white/10 px-3 py-4">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={isLoggingOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/75 transition-colors hover:bg-navy-muted hover:text-white disabled:opacity-60 lg:hidden"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {isLoggingOut ? "Signing out…" : "Sign Out"}
        </button>
        <div className="px-2">
          <p className="text-[11px] text-white/40">OLOG Workforce Platform</p>
          <p className="text-[11px] text-white/40">Phase 2 · v0.2.0</p>
        </div>
      </div>
    </aside>
  );
}
