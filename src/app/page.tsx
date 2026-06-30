import Image from "next/image";
import Link from "next/link";
import { env } from "@/lib/env";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6">
      <div className="w-full max-w-lg rounded-xl border border-border bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-4">
          <Image
            src="/olog-logo.png"
            alt="OLOG Logistics"
            width={56}
            height={56}
            className="rounded-md"
          />
          <div>
            <h1 className="text-xl font-semibold text-navy">OLOG Logistics</h1>
            <p className="text-sm text-muted-foreground">
              Workforce Management Platform
            </p>
          </div>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Enterprise multi-tenant SaaS for scheduling, compliance, shift
          marketplace, communications, and fleet inspections.
        </p>
        {!env.isProductionDeploy ? (
          <div className="rounded-md bg-navy px-4 py-3 text-sm text-navy-foreground">
            <span className="font-medium">Development:</span> Local demo data is
            available after <code className="text-xs">npm run db:seed</code>.
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center rounded-md bg-orange px-4 py-2 text-sm font-medium text-orange-foreground transition-colors hover:bg-orange-hover"
          >
            Sign In to Dashboard
          </Link>
          {!env.isProductionDeploy ? (
            <Link
              href="/api/v1/health"
              className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm font-medium text-navy transition-colors hover:bg-muted"
            >
              API Health
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
