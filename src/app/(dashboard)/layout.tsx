import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { getSessionFromCookies } from "@/lib/auth/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  const user = await enrichSessionUser(session.user);

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
