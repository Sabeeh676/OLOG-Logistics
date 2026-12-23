import { Suspense } from "react";
import { CompanySettingsPanel } from "@/components/settings/company/company-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

function CompanyFallback() {
  return <p className="text-sm text-muted-foreground">Loading company settings…</p>;
}

export default async function CompanySettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Company</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={<CompanyFallback />}>
      <CompanySettingsPanel initial={ops} />
    </Suspense>
  );
}