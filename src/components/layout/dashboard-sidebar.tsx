"use client";

import {
  Award,
  BarChart3,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CalendarOff,
  Car,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ClipboardCheck,
  Clock,
  FolderLock,
  Landmark,
  LayoutDashboard,
  ListOrdered,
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
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { getNavForUser, type NavItem } from "@/lib/auth/permissions";
import { ROLE_LABELS, type SessionUser } from "@/lib/auth/types";
import { useSharedNotifications } from "@/components/layout/notifications-context";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLogout } from "@/hooks/use-logout";
import { getConfigurableNavHrefs } from "@/lib/navigation/configurable-nav";
import {
  mergeVisibleNavOrder,
  parseNavOrder,
} from "@/lib/navigation/nav-order";
import type { TenantSettingsRecord } from "@/lib/tenant-settings/types";
import { cn } from "@/lib/utils";

const COMMUNICATIONS_HREF = "/dashboard/communications";

const ICON_MAP: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  car: Car,
  "map-pin": MapPin,
  navigation: Navigation,
  "bar-chart": BarChart3,
  award: Award,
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

function canReorderMenu(user: SessionUser): boolean {
  if (!user.tenantId) return false;
  if (user.role === "COMPANY_ADMIN" || user.role === "SYSTEM_ADMIN") {
    return true;
  }
  return user.permissions?.["settings.manage"] === true;
}

function moveItem(items: NavItem[], index: number, direction: -1 | 1): NavItem[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(nextIndex, 0, moved!);
  return next;
}

export function DashboardSidebar({ user, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useHydrated();
  const serverNavItems = getNavForUser(user);
  const serverNavKey = serverNavItems.map((item) => item.href).join("\0");
  const { logout, isLoggingOut } = useLogout();
  const { messageUnreadCount } = useSharedNotifications();
  const allowReorder = canReorderMenu(user);

  const [reorderMode, setReorderMode] = useState(false);
  const [items, setItems] = useState<NavItem[]>(serverNavItems);
  const [fullOrder, setFullOrder] = useState<string[]>(() =>
    parseNavOrder(user.navOrder, getConfigurableNavHrefs())
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!reorderMode) {
      setItems(getNavForUser(user));
      setFullOrder(parseNavOrder(user.navOrder, getConfigurableNavHrefs()));
    }
    // serverNavKey tracks applied menu order from the server session.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid looping on new user object refs
  }, [serverNavKey, reorderMode]);

  async function handleSignOut() {
    onNavigate?.();
    await logout();
  }

  async function persistOrder(nextItems: NavItem[]) {
    setSaving(true);
    setError("");
    try {
      const merged = mergeVisibleNavOrder(
        fullOrder,
        nextItems.map((item) => item.href)
      );

      await apiClient<TenantSettingsRecord>("/api/v1/tenant-settings", {
        method: "PATCH",
        body: JSON.stringify({ navOrder: merged }),
      });

      setFullOrder(merged);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save menu order.");
      setItems(getNavForUser(user));
      setFullOrder(parseNavOrder(user.navOrder, getConfigurableNavHrefs()));
    } finally {
      setSaving(false);
    }
  }

  function handleMove(index: number, direction: -1 | 1) {
    const next = moveItem(items, index, direction);
    if (next === items) return;
    setItems(next);
    void persistOrder(next);
  }

  const displayItems = reorderMode ? items : serverNavItems;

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
        {displayItems.map((item, index) => {
          const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
          const isActive =
            hydrated &&
            (pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href)));

          if (reorderMode) {
            return (
              <div
                key={item.href}
                className={cn(
                  "flex items-center gap-1 rounded-lg px-1 py-1 text-sm font-medium",
                  isActive ? "bg-orange/20 text-white" : "text-white/75"
                )}
              >
                <span className="flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5">
                  <Icon className="h-4 w-4 shrink-0 text-white/50" />
                  <span className="truncate">{item.label}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Move ${item.label} up`}
                  disabled={saving || index === 0}
                  onClick={() => handleMove(index, -1)}
                  className={cn(
                    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 text-white/80 transition-colors",
                    index === 0 || saving
                      ? "cursor-not-allowed opacity-40"
                      : "hover:border-orange hover:bg-white/10 hover:text-orange"
                  )}
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${item.label} down`}
                  disabled={saving || index === displayItems.length - 1}
                  onClick={() => handleMove(index, 1)}
                  className={cn(
                    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 text-white/80 transition-colors",
                    index === displayItems.length - 1 || saving
                      ? "cursor-not-allowed opacity-40"
                      : "hover:border-orange hover:bg-white/10 hover:text-orange"
                  )}
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
            );
          }

          const showMessageAlert =
            item.href === COMMUNICATIONS_HREF && messageUnreadCount > 0;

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
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {showMessageAlert ? (
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold",
                    isActive
                      ? "bg-white text-orange"
                      : "bg-orange text-orange-foreground"
                  )}
                  aria-label={`${messageUnreadCount} unread messages`}
                >
                  {messageUnreadCount > 99 ? "99+" : messageUnreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-white/10 px-3 py-4">
        {allowReorder && (
          <div className="space-y-2 px-1">
            <button
              type="button"
              onClick={() => {
                setError("");
                setReorderMode((current) => !current);
                setItems(serverNavItems);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                reorderMode
                  ? "bg-orange text-orange-foreground"
                  : "text-white/75 hover:bg-navy-muted hover:text-white"
              )}
            >
              <ListOrdered className="h-4 w-4 shrink-0" />
              {reorderMode ? "Done reordering" : "Reorder menu"}
            </button>
            {reorderMode && (
              <p className="px-2 text-[11px] leading-relaxed text-white/45">
                {saving
                  ? "Saving order…"
                  : "Use ↑ ↓ to move items. Changes save for the whole company."}
              </p>
            )}
            {error && (
              <p className="px-2 text-[11px] text-red-300" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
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
