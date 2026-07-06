"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { isModuleEnabledForRoute } from "@/lib/modules/registry";
import type { SessionUser } from "@/lib/auth/types";

type ModuleRouteGuardProps = {
  user: SessionUser;
};

export function ModuleRouteGuard({ user }: ModuleRouteGuardProps) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!user.enabledModules) {
      return;
    }

    if (!isModuleEnabledForRoute(pathname, user.enabledModules)) {
      router.replace("/dashboard");
    }
  }, [pathname, router, user.enabledModules]);

  return null;
}
