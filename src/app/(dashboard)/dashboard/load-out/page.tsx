import { LoadOutModule } from "@/components/compliance/load-out-module";
import { loadLoadOutBoard } from "@/lib/amazon-imports/load-out-board";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function LoadOutPage() {
  const session = await enforceRouteAccess("/dashboard/load-out");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Load Out</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view today&apos;s Amazon routes.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const board = await loadLoadOutBoard(tenantId);

  return <LoadOutModule tenantName={session.user.tenantName} initialBoard={board} />;
}
