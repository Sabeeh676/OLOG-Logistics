import { redirect } from "next/navigation";
import { enforceRouteAccess } from "@/lib/auth/guards";

export default async function VehicleInspectionsRedirectPage() {
  await enforceRouteAccess("/vehicle-inspections");
  redirect("/dashboard/inspections");
}
