import { ApiError } from "@/lib/api/errors";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import type { RosterBlockType } from "@/generated/prisma/client";
import { notifyRosterWeekPublished } from "@/lib/notifications/workforce";
import { prisma } from "@/lib/prisma";
import {
  computeRosterSummary,
  normalizeRosterWeekStart,
  toRosterWeekStartKey,
  type EmployeeRosterWeekRecord,
  type RosterWeekRecord,
} from "@/lib/roster/types";

function serializeWeek(
  week: {
    id: string;
    weekStart: Date;
    status: "DRAFT" | "PUBLISHED";
    publishedAt: Date | null;
    assignments: Array<{
      id: string;
      employeeId: string;
      dayOfWeek: number;
      blockType: RosterBlockType;
      note: string | null;
    }>;
  },
  canViewDraft: boolean
): RosterWeekRecord {
  const isDraft = week.status === "DRAFT";
  const assignments =
    isDraft && !canViewDraft
      ? []
      : week.assignments.map((assignment) => ({
          id: assignment.id,
          employeeId: assignment.employeeId,
          dayOfWeek: assignment.dayOfWeek,
          blockType: assignment.blockType,
          note: assignment.note,
        }));

  return {
    id: week.id,
    weekStart: toRosterWeekStartKey(week.weekStart),
    status: week.status,
    publishedAt: week.publishedAt?.toISOString() ?? null,
    isDraft,
    assignments,
    summary: computeRosterSummary(assignments),
  };
}

export async function getOrCreateRosterWeek(
  tenantId: string,
  weekStartInput: string,
  canViewDraft: boolean
): Promise<RosterWeekRecord> {
  await ensureRosterSchema();

  const weekStart = normalizeRosterWeekStart(weekStartInput);

  let week = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId,
        weekStart,
      },
    },
    include: {
      assignments: {
        orderBy: [{ employeeId: "asc" }, { dayOfWeek: "asc" }],
      },
    },
  });

  if (!week) {
    if (!canViewDraft) {
      throw new ApiError(404, "Roster not published for this week.");
    }

    week = await prisma.rosterWeek.create({
      data: {
        tenantId,
        weekStart,
        status: "DRAFT",
      },
      include: {
        assignments: true,
      },
    });
  }

  if (week.status === "DRAFT" && !canViewDraft) {
    throw new ApiError(404, "Roster not published for this week.");
  }

  return serializeWeek(week, canViewDraft);
}

export async function upsertRosterAssignment(input: {
  tenantId: string;
  weekStart: string;
  employeeId: string;
  dayOfWeek: number;
  blockType: RosterBlockType | null;
  note: string | null;
}): Promise<RosterWeekRecord> {
  await ensureRosterSchema();

  const weekStart = normalizeRosterWeekStart(input.weekStart);

  const employee = await prisma.employee.findFirst({
    where: {
      id: input.employeeId,
      tenantId: input.tenantId,
      isActive: true,
    },
    select: { id: true },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }

  let week = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId: input.tenantId,
        weekStart,
      },
    },
  });

  if (!week) {
    week = await prisma.rosterWeek.create({
      data: {
        tenantId: input.tenantId,
        weekStart,
        status: "DRAFT",
      },
    });
  }

  const existingAssignment = await prisma.rosterAssignment.findUnique({
    where: {
      rosterWeekId_employeeId_dayOfWeek: {
        rosterWeekId: week.id,
        employeeId: input.employeeId,
        dayOfWeek: input.dayOfWeek,
      },
    },
  });

  const nextNote = input.note?.trim() || null;
  const clearingCell = !input.blockType;
  const unchanged = clearingCell
    ? !existingAssignment
    : Boolean(
        existingAssignment &&
          existingAssignment.blockType === input.blockType &&
          (existingAssignment.note ?? null) === nextNote
      );

  // No-op saves must not flip a published week back to draft (e.g. blur after Publish).
  if (unchanged) {
    const refreshed = await prisma.rosterWeek.findUniqueOrThrow({
      where: { id: week.id },
      include: {
        assignments: {
          orderBy: [{ employeeId: "asc" }, { dayOfWeek: "asc" }],
        },
      },
    });
    return serializeWeek(refreshed, true);
  }

  if (week.status === "PUBLISHED") {
    week = await prisma.rosterWeek.update({
      where: { id: week.id },
      data: {
        status: "DRAFT",
        publishedAt: null,
        publishedByUserId: null,
      },
    });
  }

  if (!input.blockType) {
    await prisma.rosterAssignment.deleteMany({
      where: {
        rosterWeekId: week.id,
        employeeId: input.employeeId,
        dayOfWeek: input.dayOfWeek,
      },
    });
  } else {
    await prisma.rosterAssignment.upsert({
      where: {
        rosterWeekId_employeeId_dayOfWeek: {
          rosterWeekId: week.id,
          employeeId: input.employeeId,
          dayOfWeek: input.dayOfWeek,
        },
      },
      create: {
        tenantId: input.tenantId,
        rosterWeekId: week.id,
        employeeId: input.employeeId,
        dayOfWeek: input.dayOfWeek,
        blockType: input.blockType,
        note: nextNote,
      },
      update: {
        blockType: input.blockType,
        note: nextNote,
      },
    });
  }

  const refreshed = await prisma.rosterWeek.findUniqueOrThrow({
    where: { id: week.id },
    include: {
      assignments: {
        orderBy: [{ employeeId: "asc" }, { dayOfWeek: "asc" }],
      },
    },
  });

  return serializeWeek(refreshed, true);
}

export async function getEmployeePublishedRoster(
  tenantId: string,
  employeeId: string,
  weekStartInput: string
): Promise<EmployeeRosterWeekRecord> {
  await ensureRosterSchema();

  const weekStart = normalizeRosterWeekStart(weekStartInput);

  const week = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId,
        weekStart,
      },
    },
    include: {
      assignments: {
        where: { employeeId },
        orderBy: { dayOfWeek: "asc" },
      },
    },
  });

  if (!week || week.status !== "PUBLISHED" || !week.publishedAt) {
    throw new ApiError(404, "Roster not published for this week.");
  }

  return {
    weekStart: toRosterWeekStartKey(week.weekStart),
    publishedAt: week.publishedAt.toISOString(),
    assignments: week.assignments.map((assignment) => ({
      dayOfWeek: assignment.dayOfWeek,
      blockType: assignment.blockType,
      note: assignment.note,
    })),
  };
}

export type PublishRosterWeekResult = {
  week: RosterWeekRecord;
  notifiedEmployees: number;
};

export async function publishRosterWeek(
  tenantId: string,
  weekStartInput: string,
  publishedByUserId: string
): Promise<PublishRosterWeekResult> {
  await ensureRosterSchema();

  const weekStart = normalizeRosterWeekStart(weekStartInput);

  let week = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId,
        weekStart,
      },
    },
  });

  if (!week) {
    week = await prisma.rosterWeek.create({
      data: {
        tenantId,
        weekStart,
        status: "DRAFT",
      },
    });
  }

  const published = await prisma.rosterWeek.update({
    where: { id: week.id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      publishedByUserId,
    },
    include: {
      assignments: {
        orderBy: [{ employeeId: "asc" }, { dayOfWeek: "asc" }],
      },
    },
  });

  const employeeIds = [...new Set(published.assignments.map((a) => a.employeeId))];
  for (const employeeId of employeeIds) {
    const count = published.assignments.filter((a) => a.employeeId === employeeId).length;
    void notifyRosterWeekPublished({
      tenantId,
      employeeId,
      weekStart,
      assignmentCount: count,
    }).catch((error) => {
      console.error("[notify:roster-published]", error);
    });
  }

  return {
    week: serializeWeek(published, true),
    notifiedEmployees: employeeIds.length,
  };
}

export type CopyRosterWeekResult = {
  copied: number;
  skipped: number;
  week: RosterWeekRecord;
};

export async function copyRosterWeek(
  tenantId: string,
  sourceWeekStartInput: string,
  targetWeekStartInput: string
): Promise<CopyRosterWeekResult> {
  await ensureRosterSchema();

  const sourceWeekStart = normalizeRosterWeekStart(sourceWeekStartInput);
  const targetWeekStart = normalizeRosterWeekStart(targetWeekStartInput);

  if (sourceWeekStart.getTime() === targetWeekStart.getTime()) {
    throw new ApiError(400, "Source and target weeks must be different.");
  }

  const sourceWeek = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId,
        weekStart: sourceWeekStart,
      },
    },
    include: { assignments: true },
  });

  if (!sourceWeek || sourceWeek.assignments.length === 0) {
    throw new ApiError(400, "No roster assignments found in the source week to copy.");
  }

  const activeEmployeeIds = new Set(
    (
      await prisma.employee.findMany({
        where: { tenantId, isActive: true },
        select: { id: true },
      })
    ).map((employee) => employee.id)
  );

  const assignmentsToCopy = sourceWeek.assignments.filter((assignment) =>
    activeEmployeeIds.has(assignment.employeeId)
  );
  const skipped = sourceWeek.assignments.length - assignmentsToCopy.length;

  if (assignmentsToCopy.length === 0) {
    throw new ApiError(400, "No roster assignments from active employees to copy.");
  }

  let targetWeek = await prisma.rosterWeek.findUnique({
    where: {
      tenantId_weekStart: {
        tenantId,
        weekStart: targetWeekStart,
      },
    },
  });

  if (!targetWeek) {
    targetWeek = await prisma.rosterWeek.create({
      data: {
        tenantId,
        weekStart: targetWeekStart,
        status: "DRAFT",
      },
    });
  } else if (targetWeek.status === "PUBLISHED") {
    targetWeek = await prisma.rosterWeek.update({
      where: { id: targetWeek.id },
      data: {
        status: "DRAFT",
        publishedAt: null,
        publishedByUserId: null,
      },
    });
  }

  await prisma.$transaction([
    prisma.rosterAssignment.deleteMany({
      where: { rosterWeekId: targetWeek.id },
    }),
    prisma.rosterAssignment.createMany({
      data: assignmentsToCopy.map((assignment) => ({
        tenantId,
        rosterWeekId: targetWeek.id,
        employeeId: assignment.employeeId,
        dayOfWeek: assignment.dayOfWeek,
        blockType: assignment.blockType,
        note: assignment.note,
      })),
    }),
  ]);

  const refreshed = await prisma.rosterWeek.findUniqueOrThrow({
    where: { id: targetWeek.id },
    include: {
      assignments: {
        orderBy: [{ employeeId: "asc" }, { dayOfWeek: "asc" }],
      },
    },
  });

  return {
    copied: assignmentsToCopy.length,
    skipped,
    week: serializeWeek(refreshed, true),
  };
}
