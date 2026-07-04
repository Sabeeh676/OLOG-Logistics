import { redirect } from "next/navigation";
import { canAccessRoute, getRolesForRoute } from "@/lib/auth/permissions";
import {
  enrichSessionUser,
  isCoordinatorUser,
} from "@/lib/auth/dispatcher-auth";
import { hasPermission } from "@/lib/security/permissions";
import { getSessionFromCookies } from "@/lib/auth/session";
import type { UserRole } from "@/lib/auth/types";

/** Server-side RBAC guard for dashboard pages. Redirects unauthorized users to /dashboard. */
export async function enforceRouteAccess(pathname: string) {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  if (!canAccessRoute(session.user.role, pathname)) {
    redirect("/dashboard");
  }

  return session;
}

/** Server-side guard for scheduling, dispatch, and other coordinator tools. */
export async function enforceCoordinatorAccess() {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  const user = await enrichSessionUser(session.user);

  const coordinatorByPermission =
    user.permissions &&
    (hasPermission(user.permissions, "scheduling.manage") ||
      hasPermission(user.permissions, "dispatch.manage"));

  if (!coordinatorByPermission && !isCoordinatorUser(user)) {
    redirect("/dashboard");
  }

  return { ...session, user };
}

/** Server-side guard requiring one of the allowed roles. */
export async function enforceRoles(allowedRoles: UserRole[]) {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  if (!allowedRoles.includes(session.user.role)) {
    redirect("/dashboard");
  }

  return session;
}

/** Returns allowed roles for a route (for page metadata / debugging). */
export function routeAllowedRoles(pathname: string): UserRole[] | null {
  return getRolesForRoute(pathname);
}
