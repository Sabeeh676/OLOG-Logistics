import { redirect } from "next/navigation";
import { TasksModule } from "@/components/tasks/tasks-module";
import { TasksSetupRequired } from "@/components/tasks/tasks-setup-required";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { listShiftOptionsForTasks, listTasks } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import {
  listEmployeeWorkItems,
  listTeamWorkItems,
} from "@/lib/work-items/service";

type TasksPageProps = {
  searchParams: Promise<{ focus?: string }>;
};

export default async function TasksPage({ searchParams }: TasksPageProps) {
  const session = await enforceRouteAccess("/dashboard/tasks");
  const tenantId = session.user.tenantId;
  const { focus } = await searchParams;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);

  const employee = await resolveEmployeeForSession(tenantId, session.user);
  const isManager =
    session.user.role === "COMPANY_ADMIN" ||
    session.user.role === "SUPERVISOR";

  if (!employee && !isManager) {
    redirect("/dashboard");
  }

  try {
    const myWorkItems = employee
      ? await listEmployeeWorkItems(tenantId, employee.id)
      : [];

    const [teamTasks, employees, shiftOptions, teamWorkItems] = isManager
      ? await Promise.all([
          listTasks(tenantId),
          prisma.employee.findMany({
            where: { tenantId, isActive: true },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
            },
            orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          }),
          listShiftOptionsForTasks(tenantId),
          listTeamWorkItems(tenantId),
        ])
      : [[], [], [], []];

    const viewerName = employee
      ? formatFullName(employee.firstName, employee.lastName)
      : session.user.name;

    return (
      <TasksModule
        role={session.user.role}
        initialMyWorkItems={myWorkItems}
        initialTeamWorkItems={teamWorkItems}
        initialTeamTasks={teamTasks}
        employees={employees}
        shiftOptions={shiftOptions}
        viewerName={viewerName}
        focusKey={focus ?? null}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load tasks.";
    return <TasksSetupRequired errorMessage={message} />;
  }
}
