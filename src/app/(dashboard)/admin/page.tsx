import Link from "next/link";
import { enforceRoles } from "@/lib/auth/guards";

export default async function AdminPage() {
  await enforceRoles(["SYSTEM_ADMIN"]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">System Administration</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Global platform controls for root system administrators.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/tenants"
          className="rounded-xl border border-border bg-white p-6 shadow-sm transition-colors hover:border-orange/40"
        >
          <h3 className="font-semibold text-navy">Tenant Management</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            View all companies, employee counts, and suspend or activate tenants.
          </p>
        </Link>
        <Link
          href="/admin/audit"
          className="rounded-xl border border-border bg-white p-6 shadow-sm transition-colors hover:border-orange/40"
        >
          <h3 className="font-semibold text-navy">Global Audit Log</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Search compliance events across every tenant in the platform.
          </p>
        </Link>
      </div>
    </div>
  );
}
