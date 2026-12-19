import Link from "next/link";
import { AmazonStationSync } from "@/components/compliance/amazon-station-sync";
import { loadAmazonJobs } from "@/lib/amazon-imports/jobs";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function AmazonStationPage() {
  const session = await enforceRouteAccess("/dashboard/amazon");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Amazon station</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view Amazon station numbers.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const jobs = await loadAmazonJobs(tenantId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">Amazon station</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The Amazon reports and station numbers for this station
          {session.user.tenantName ? `, for ${session.user.tenantName}` : ""}. Open
          Performance, Routes & Vans, DVIC Times, or Lunch Breaks for the detail.
        </p>
      </div>
      <AmazonStationSync />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {jobs.map((job) => (
          <div key={job.title} className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {job.title}
            </p>
            <p className="mt-2 text-xl font-bold text-navy">{job.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{job.hint}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-sm font-medium">
        <Link href="/dashboard/performance" className="text-orange">
          Performance
        </Link>
        <Link href="/dashboard/load-out" className="text-orange">
          Load Out
        </Link>
        <Link href="/dashboard/routes" className="text-orange">
          Routes and vans
        </Link>
        <Link href="/dashboard/vans" className="text-orange">
          Vans and assets
        </Link>
        <Link href="/dashboard/dvic" className="text-orange">
          DVIC times
        </Link>
        <Link href="/dashboard/lunch" className="text-orange">
          Lunch breaks
        </Link>
      </div>
    </div>
  );
}
