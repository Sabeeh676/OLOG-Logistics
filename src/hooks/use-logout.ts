"use client";

import { useCallback, useState } from "react";

export function useLogout() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      window.location.assign("/login");
    } catch {
      window.location.assign("/login");
    } finally {
      setIsLoggingOut(false);
    }
  }, []);

  return { logout, isLoggingOut };
}
