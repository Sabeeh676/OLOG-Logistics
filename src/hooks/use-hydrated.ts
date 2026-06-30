import { useEffect, useState } from "react";

/** True after the client has mounted — use to avoid SSR/client pathname or locale mismatches. */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return hydrated;
}
