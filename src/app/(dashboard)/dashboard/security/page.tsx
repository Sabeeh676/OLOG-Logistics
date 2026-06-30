import { SecurityModule } from "@/components/security/security-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { getUserSecuritySettings } from "@/lib/auth/security";

export default async function SecurityPage() {
  const session = await enforceRouteAccess("/dashboard/security");
  const security = await getUserSecuritySettings(session.user.id);

  return <SecurityModule initialSecurity={security} />;
}
