import type { EmployeeWorkStatus } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api/errors";
import { formatVehicleLabel } from "@/lib/dispatch/types";
import { formatAppShiftTimeRange } from "@/lib/format/date";
import { notifyEmployeeWorkStatusUpdated } from "@/lib/work-items/notify";
import {
  employeeVisibleShiftFilter,
  publishAssignedDraftShiftsForEmployee,
} from "@/lib/shifts/publish";
import { listTasks } from "@/lib/tasks/service";
import type { TaskRecord } from "@/lib/tasks/types";
import { TASK_STATUS_LABELS } from "@/lib/tasks/types";
import { prisma } from "@/lib/prisma";
import {
  normalizeEmployeeWorkStatus,
  type WorkItemFilterStatus,
  type WorkItemKind,
  type WorkItemRecord,
} from "@/lib/work-items/types";

function taskToWorkItem(task: TaskRecord): WorkItemRecord {
  const status: WorkItemFilterStatus =
    task.status === "CANCELLED"
      ? "CANCELLED"
      : task.status === "COMPLETED"
        ? "COMPLETED"
        : task.status === "IN_PROGRESS"
          ? "IN_PROGRESS"
          : "PENDING";

  return {
    kind: "TASK",
    id: task.id,
    focusKey: `TASK:${task.id}`,
    title: task.title,
    description: task.description,
    status,
    employeeStatus: null,
    priority: task.priority,
    dueDate: task.dueDate,
    updatedAt: task.updatedAt,
    meta: {
      startTime: task.shift?.startTime,
      endTime: task.shift?.endTime,
      location: task.shift?.locationName,
      operationalStatus: TASK_STATUS_LABELS[task.status],
    },
    task,
  };
}

function shiftToWorkItem(shift: {
  id: string;
  startTime: Date;
  endTime: Date;
  locationName: string | null;
  status: string;
  employeeWorkStatus: EmployeeWorkStatus;
  updatedAt: Date;
}): WorkItemRecord {
  const when = formatAppShiftTimeRange(
    shift.startTime.toISOString(),
    shift.endTime.toISOString()
  );

  return {
    kind: "SHIFT",
    id: shift.id,
    focusKey: `SHIFT:${shift.id}`,
    title: "Scheduled shift",
    description: when,
    status: normalizeEmployeeWorkStatus(shift.employeeWorkStatus),
    employeeStatus: shift.employeeWorkStatus,
    priority: "MEDIUM",
    dueDate: shift.startTime.toISOString().slice(0, 10),
    updatedAt: shift.updatedAt.toISOString(),
    meta: {
      startTime: shift.startTime.toISOString(),
      endTime: shift.endTime.toISOString(),
      location: shift.locationName,
      operationalStatus: shift.status,
    },
  };
}

function routeToWorkItem(route: {
  id: string;
  routeNumber: string;
  origin: string;
  destination: string;
  status: string;
  employeeWorkStatus: EmployeeWorkStatus;
  updatedAt: Date;
  vehicle: {
    unitNumber: string;
    make: string | null;
    model: string | null;
    licensePlate: string | null;
  } | null;
}): WorkItemRecord {
  return {
    kind: "DISPATCH",
    id: route.id,
    focusKey: `DISPATCH:${route.id}`,
    title: `Dispatch ${route.routeNumber}`,
    description: `${route.origin} → ${route.destination}`,
    status: normalizeEmployeeWorkStatus(route.employeeWorkStatus),
    employeeStatus: route.employeeWorkStatus,
    priority: "HIGH",
    dueDate: null,
    updatedAt: route.updatedAt.toISOString(),
    meta: {
      routeNumber: route.routeNumber,
      origin: route.origin,
      destination: route.destination,
      vehicleLabel: route.vehicle ? formatVehicleLabel(route.vehicle) : undefined,
      operationalStatus: route.status,
    },
  };
}

export async function listEmployeeWorkItems(
  tenantId: string,
  employeeId: string
): Promise<WorkItemRecord[]> {
  await publishAssignedDraftShiftsForEmployee(tenantId, employeeId);

  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 60);
  const lookback = new Date(now);
  lookback.setDate(lookback.getDate() - 7);

  const [tasks, shifts, routes] = await Promise.all([
    listTasks(tenantId, { assigneeId: employeeId }),
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId,
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: lookback, lte: horizon },
        ...employeeVisibleShiftFilter,
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        locationName: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.route.findMany({
      where: {
        tenantId,
        driverId: employeeId,
        status: { in: ["PENDING", "EN_ROUTE", "DELIVERED"] },
        updatedAt: { gte: lookback },
      },
      select: {
        id: true,
        routeNumber: true,
        origin: true,
        destination: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
        vehicle: {
          select: {
            unitNumber: true,
            make: true,
            model: true,
            licensePlate: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const items: WorkItemRecord[] = [
    ...tasks.map(taskToWorkItem),
    ...shifts.map(shiftToWorkItem),
    ...routes.map(routeToWorkItem),
  ];

  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function listTeamWorkItems(tenantId: string): Promise<WorkItemRecord[]> {
  const lookback = new Date();
  lookback.setDate(lookback.getDate() - 14);

  const [tasks, shifts, routes] = await Promise.all([
    listTasks(tenantId),
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId: { not: null },
        status: { in: ["ASSIGNED", "COMPLETED"] },
        updatedAt: { gte: lookback },
        ...employeeVisibleShiftFilter,
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        locationName: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
      orderBy: { startTime: "desc" },
      take: 100,
    }),
    prisma.route.findMany({
      where: {
        tenantId,
        driverId: { not: null },
        status: { in: ["PENDING", "EN_ROUTE", "DELIVERED"] },
        updatedAt: { gte: lookback },
      },
      select: {
        id: true,
        routeNumber: true,
        origin: true,
        destination: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
        vehicle: {
          select: {
            unitNumber: true,
            make: true,
            model: true,
            licensePlate: true,
          },
        },
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  ]);

  const items: WorkItemRecord[] = [
    ...tasks.map((task) => ({
      ...taskToWorkItem(task),
      assignee: {
        id: task.assignee.id,
        firstName: task.assignee.firstName,
        lastName: task.assignee.lastName,
        employeeCode: task.assignee.employeeCode,
      },
    })),
    ...shifts.map((shift) => ({
      ...shiftToWorkItem(shift),
      assignee: shift.employee
        ? {
            id: shift.employee.id,
            firstName: shift.employee.firstName,
            lastName: shift.employee.lastName,
            employeeCode: shift.employee.employeeCode,
          }
        : undefined,
    })),
    ...routes.map((route) => ({
      ...routeToWorkItem(route),
      assignee: route.driver
        ? {
            id: route.driver.id,
            firstName: route.driver.firstName,
            lastName: route.driver.lastName,
            employeeCode: route.driver.employeeCode,
          }
        : undefined,
    })),
  ];

  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

const ALLOWED_TRANSITIONS: Record<EmployeeWorkStatus, EmployeeWorkStatus[]> = {
  PENDING: ["ACKNOWLEDGED", "IN_PROGRESS", "UNABLE"],
  ACKNOWLEDGED: ["IN_PROGRESS", "UNABLE"],
  IN_PROGRESS: ["COMPLETED", "UNABLE"],
  COMPLETED: [],
  UNABLE: [],
};

export async function updateEmployeeWorkItemStatus(
  tenantId: string,
  employeeId: string,
  input: {
    kind: WorkItemKind;
    id: string;
    status: EmployeeWorkStatus;
    notes?: string;
  }
): Promise<WorkItemRecord> {
  if (input.kind === "TASK") {
    throw new ApiError(400, "Use the task actions to update manual tasks.");
  }

  if (input.kind === "SHIFT") {
    const shift = await prisma.shift.findFirst({
      where: { id: input.id, tenantId, employeeId },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        locationName: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
        employee: {
          select: { firstName: true, lastName: true, employeeCode: true },
        },
      },
    });

    if (!shift) {
      throw new ApiError(404, "Shift not found.");
    }

    if (!ALLOWED_TRANSITIONS[shift.employeeWorkStatus].includes(input.status)) {
      throw new ApiError(400, "That status change is not allowed.");
    }

    const updated = await prisma.shift.update({
      where: { id: shift.id },
      data: {
        employeeWorkStatus: input.status,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        locationName: true,
        status: true,
        employeeWorkStatus: true,
        updatedAt: true,
      },
    });

    const item = shiftToWorkItem(updated);
    void notifyEmployeeWorkStatusUpdated({
      tenantId,
      employeeName: `${shift.employee?.firstName ?? ""} ${shift.employee?.lastName ?? ""}`.trim(),
      employeeCode: shift.employee?.employeeCode ?? "",
      kind: "SHIFT",
      title: item.title,
      description: item.description,
      status: input.status,
    }).catch((error) => {
      console.error("[notify:work-item-status]", error);
    });

    return item;
  }

  const route = await prisma.route.findFirst({
    where: { id: input.id, tenantId, driverId: employeeId },
    select: {
      id: true,
      routeNumber: true,
      origin: true,
      destination: true,
      status: true,
      employeeWorkStatus: true,
      updatedAt: true,
      deployedAt: true,
      deliveredAt: true,
      vehicle: {
        select: {
          unitNumber: true,
          make: true,
          model: true,
          licensePlate: true,
        },
      },
      driver: {
        select: { firstName: true, lastName: true, employeeCode: true },
      },
    },
  });

  if (!route) {
    throw new ApiError(404, "Dispatch not found.");
  }

  if (!ALLOWED_TRANSITIONS[route.employeeWorkStatus].includes(input.status)) {
    throw new ApiError(400, "That status change is not allowed.");
  }

  const routePatch: {
    employeeWorkStatus: EmployeeWorkStatus;
    status?: "EN_ROUTE" | "DELIVERED";
    deployedAt?: Date;
    deliveredAt?: Date;
    notes?: string;
  } = {
    employeeWorkStatus: input.status,
  };

  if (input.status === "IN_PROGRESS" && route.status === "PENDING") {
    routePatch.status = "EN_ROUTE";
    routePatch.deployedAt = route.deployedAt ?? new Date();
  }

  if (input.status === "COMPLETED" && route.status !== "DELIVERED") {
    routePatch.status = "DELIVERED";
    routePatch.deliveredAt = route.deliveredAt ?? new Date();
  }

  if (input.notes?.trim()) {
    routePatch.notes = input.notes.trim();
  }

  const updated = await prisma.route.update({
    where: { id: route.id },
    data: routePatch,
    select: {
      id: true,
      routeNumber: true,
      origin: true,
      destination: true,
      status: true,
      employeeWorkStatus: true,
      updatedAt: true,
      vehicle: {
        select: {
          unitNumber: true,
          make: true,
          model: true,
          licensePlate: true,
        },
      },
    },
  });

  const item = routeToWorkItem(updated);
  void notifyEmployeeWorkStatusUpdated({
    tenantId,
    employeeName: `${route.driver?.firstName ?? ""} ${route.driver?.lastName ?? ""}`.trim(),
    employeeCode: route.driver?.employeeCode ?? "",
    kind: "DISPATCH",
    title: item.title,
    description: item.description,
    status: input.status,
  }).catch((error) => {
    console.error("[notify:work-item-status]", error);
  });

  return item;
}

export function workItemHref(focusKey: string): string {
  return `/dashboard/tasks?focus=${encodeURIComponent(focusKey)}`;
}
