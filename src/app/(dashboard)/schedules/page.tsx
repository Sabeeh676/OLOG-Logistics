import { redirect } from "next/navigation";
import { enforceRouteAccess } from "@/lib/auth/guards";

export default async function SchedulesPage() {
  await enforceRouteAccess("/schedules");
  redirect("/dashboard/my-schedule");
}
