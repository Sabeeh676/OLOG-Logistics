import { getOpsSettings } from "@/lib/ops-settings/service";
import { prisma } from "@/lib/prisma";
import type { SetupStats } from "@/components/settings/setup/setup-settings-panel";

export async function loadSetupStats(tenantId: string): Promise<SetupStats> {
  const ops = await getOpsSettings(tenantId);

  const [teamMembers, schedules, roles] = await Promise.all([
    prisma.employee.count({ where: { tenantId } }),
    prisma.shift.count({ where: { tenantId } }),
    prisma.securityProfile.count({ where: { tenantId } }),
  ]);

  const activeChecklist = [
    ...ops.checklist.preShift,
    ...ops.checklist.postShift,
  ].filter((item) => item.active).length;

  const activeCategories = ops.taskCategories.filter((c) => c.active).length;

  return {
    stations: ops.stations.length,
    waves: ops.waves.length,
    roles,
    teamMembers,
    schedules,
    taskCategories: activeCategories,
    checklistItems: activeChecklist,
  };
}