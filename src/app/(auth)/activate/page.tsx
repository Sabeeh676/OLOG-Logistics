import { Suspense } from "react";
import ActivatePage from "./activate-page";

export default function ActivateRoute() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      }
    >
      <ActivatePage />
    </Suspense>
  );
}
