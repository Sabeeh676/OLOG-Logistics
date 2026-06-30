import { redirect } from "next/navigation";
import { TasksModule } from "@/components/tasks/tasks-module";
import { TasksSetupRequired } from "@/components/tasks/tasks-setup-required";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { listShiftOptionsForTasks, listTasks } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function TasksPage() {
  const session = await enforceRouteAccess("/dashboard/tasks");
  const tenantId = session.user.tenantId;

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
    const myTasks = employee
      ? await listTasks(tenantId, { assigneeId: employee.id })
      : [];

    const [teamTasks, employees, shiftOptions] = isManager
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
        ])
      : [[], [], []];

    const viewerName = employee
      ? formatFullName(employee.firstName, employee.lastName)
      : session.user.name;

    return (
      <TasksModule
        role={session.user.role}
        initialMyTasks={myTasks}
        initialTeamTasks={teamTasks}
        employees={employees}
        shiftOptions={shiftOptions}
        viewerName={viewerName}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load tasks.";
    return <TasksSetupRequired errorMessage={message} />;
  }
}
