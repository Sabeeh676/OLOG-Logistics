import { Suspense } from "react";
import { env } from "@/lib/env";
import LoginPage from "./login-page";

export default function LoginRoute() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      }
    >
      <LoginPage showDemoAccounts={!env.isProductionDeploy} />
    </Suspense>
  );
}
