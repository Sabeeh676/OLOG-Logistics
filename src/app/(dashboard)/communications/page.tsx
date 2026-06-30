import { redirect } from "next/navigation";
import { enforceRouteAccess } from "@/lib/auth/guards";

export default async function CommunicationsRedirectPage() {
  await enforceRouteAccess("/communications");
  redirect("/dashboard/communications");
}
