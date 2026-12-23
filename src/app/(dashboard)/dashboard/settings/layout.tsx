import { SettingsShell } from "@/components/settings/shell/settings-shell";
import { enforceRoles } from "@/lib/auth/guards";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await enforceRoles(["COMPANY_ADMIN"]);

  return (
    <SettingsShell tenantName={session.user.tenantName}>{children}</SettingsShell>
  );
}