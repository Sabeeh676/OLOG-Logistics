import { AccountDeletionSettingsPanel } from "@/components/settings/account-deletion/account-deletion-settings-panel";
import { listPendingAccountDeletionRequests } from "@/lib/account-deletion/service";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function AccountDeletionSettingsPage() {
  const { tenantId } = await loadSettingsPageContext();

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Account deletion requests</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  const requests = await listPendingAccountDeletionRequests(tenantId);
  return <AccountDeletionSettingsPanel initialRequests={requests} />;
}