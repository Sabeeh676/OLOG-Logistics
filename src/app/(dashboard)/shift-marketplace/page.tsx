import { redirect } from "next/navigation";
import { enforceRouteAccess } from "@/lib/auth/guards";

export default async function ShiftMarketplaceRedirectPage() {
  await enforceRouteAccess("/shift-marketplace");
  redirect("/dashboard/marketplace");
}
