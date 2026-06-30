import { prisma, withPrismaRetry } from "@/lib/prisma";
import { generateTimesheetForEmployee } from "@/lib/timesheets/generate";
import { getPayPeriodBounds } from "@/lib/timesheets/pay-period";
import { withTenant } from "@/lib/tenant/context";
import type { CompanyHolidayRecord } from "@/lib/holidays/types";
import { serializeCompanyHoliday } from "@/lib/holidays/types";

export async function listCompanyHolidays(
  tenantId: string,
  options?: { year?: number; includeInactive?: boolean }
): Promise<CompanyHolidayRecord[]> {
  const where: {
    tenantId: string;
    isActive?: boolean;
    date?: { gte: Date; lte: Date };
  } = { tenantId };

  if (!options?.includeInactive) {
    where.isActive = true;
  }

  if (options?.year) {
    where.date = {
      gte: new Date(`${options.year}-01-01T00:00:00`),
      lte: new Date(`${options.year}-12-31T23:59:59.999`),
    };
  }

  const rows = await withPrismaRetry(() =>
    prisma.companyHoliday.findMany({
      where,
      orderBy: [{ date: "asc" }, { name: "asc" }],
    })
  );

  return rows.map(serializeCompanyHoliday);
}

export async function getHolidayDateKeys(
  tenantId: string,
  periodStart: Date,
  periodEnd: Date
): Promise<Set<string>> {
  const holidays = await withPrismaRetry(() =>
    prisma.companyHoliday.findMany({
      where: {
        tenantId,
        isActive: true,
        date: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      select: { date: true },
    })
  );

  return new Set(holidays.map((holiday) => holiday.date.toISOString().slice(0, 10)));
}

export async function createCompanyHoliday(
  tenantId: string,
  input: { name: string; date: string; isActive?: boolean }
): Promise<CompanyHolidayRecord> {
  const holiday = await withPrismaRetry(() =>
    prisma.companyHoliday.create({
      data: withTenant(tenantId, {
        name: input.name.trim(),
        date: new Date(`${input.date}T12:00:00`),
        isActive: input.isActive ?? true,
      }),
    })
  );

  await regenerateDraftTimesheetsForHolidayDate(tenantId, holiday.date);

  return serializeCompanyHoliday(holiday);
}

export async function updateCompanyHoliday(
  tenantId: string,
  holidayId: string,
  input: { name?: string; date?: string; isActive?: boolean }
): Promise<CompanyHolidayRecord> {
  const existing = await prisma.companyHoliday.findFirst({
    where: { id: holidayId, tenantId },
  });

  if (!existing) {
    throw new Error("Holiday not found.");
  }

  const holiday = await withPrismaRetry(() =>
    prisma.companyHoliday.update({
      where: { id: holidayId },
      data: {
        name: input.name?.trim(),
        date: input.date ? new Date(`${input.date}T12:00:00`) : undefined,
        isActive: input.isActive,
      },
    })
  );

  await regenerateDraftTimesheetsForHolidayDate(tenantId, existing.date);
  if (input.date) {
    await regenerateDraftTimesheetsForHolidayDate(
      tenantId,
      new Date(`${input.date}T12:00:00`)
    );
  }

  return serializeCompanyHoliday(holiday);
}

export async function deleteCompanyHoliday(
  tenantId: string,
  holidayId: string
): Promise<void> {
  const existing = await prisma.companyHoliday.findFirst({
    where: { id: holidayId, tenantId },
    select: { id: true, date: true },
  });

  if (!existing) {
    throw new Error("Holiday not found.");
  }

  await withPrismaRetry(() =>
    prisma.companyHoliday.delete({
      where: { id: holidayId },
    })
  );

  await regenerateDraftTimesheetsForHolidayDate(tenantId, existing.date);
}

/** Rebuild draft/rejected timesheets when holiday calendar changes. */
async function regenerateDraftTimesheetsForHolidayDate(
  tenantId: string,
  holidayDate: Date
) {
  const bounds = getPayPeriodBounds(holidayDate);
  const sheets = await prisma.timesheet.findMany({
    where: {
      tenantId,
      periodStart: bounds.periodStart,
      status: { in: ["DRAFT", "REJECTED"] },
    },
    select: { employeeId: true },
  });

  for (const sheet of sheets) {
    await generateTimesheetForEmployee(tenantId, sheet.employeeId, {
      periodStart: bounds.periodStart,
      force: true,
    });
  }
}
