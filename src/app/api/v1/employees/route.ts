import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  EMPLOYEE_READ_ROLES,
  EMPLOYEE_WRITE_ROLES,
  requireApiRoles,
} from "@/lib/auth/api-auth";
import { employeeActiveRoutesInclude } from "@/lib/employees/queries";
import { serializeEmployee } from "@/lib/employees/types";
import { generateEmployeeCode } from "@/lib/employees/codes";
import {
  provisionUserForEmployee,
  syncUserFromEmployee,
} from "@/lib/users/provision-user";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createEmployeeSchema } from "@/lib/validations";
import { queueWebhookEvent } from "@/lib/webhooks/dispatch";
import type { Prisma } from "@/generated/prisma/client";

const employeeListInclude = {
  department: true,
  certifications: true,
  ...employeeActiveRoutesInclude,
  user: {
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
    },
  },
} as const;

export async function GET() {
  try {
    await requireApiRoles(EMPLOYEE_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();

    const employees = await prisma.employee.findMany({
      where: { tenantId },
      include: employeeListInclude,
      orderBy: [{ isActive: "desc" }, { lastName: "asc" }],
    });

    return jsonOk(employees.map(serializeEmployee));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(EMPLOYEE_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const body = createEmployeeSchema.parse(await request.json());

    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data: withTenant(tenantId, {
          employeeCode: body.employeeCode ?? generateEmployeeCode(),
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email.trim().toLowerCase(),
          phone: body.phone,
          role: body.role,
          hireDate: body.hireDate ? new Date(body.hireDate) : undefined,
          departmentId: body.departmentId,
          position: body.position,
          jobRole: body.jobRole ?? undefined,
          supervisorId: body.supervisorId,
          driverLicense: body.driverLicense,
          licenseExpiration: body.licenseExpiration
            ? new Date(`${body.licenseExpiration}T00:00:00.000Z`)
            : undefined,
          hourlyRate: body.hourlyRate,
          overtimeRate: body.overtimeRate,
          payrollId: body.payrollId,
          certificationAlerts: body.certificationAlerts as
            | Prisma.InputJsonValue
            | undefined,
        }),
      });

      await provisionUserForEmployee(
        tenantId,
        {
          id: created.id,
          email: created.email,
          role: created.role,
          firstName: created.firstName,
          lastName: created.lastName,
        },
        tx
      );

      return tx.employee.findUniqueOrThrow({
        where: { id: created.id },
        include: employeeListInclude,
      });
    });

    const { syncEmployeeOnboardingItems } = await import("@/lib/hr/onboarding");
    await syncEmployeeOnboardingItems(tenantId, employee.id);

    queueWebhookEvent(tenantId, "employee.created", {
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      email: employee.email,
      firstName: employee.firstName,
      lastName: employee.lastName,
      role: employee.role,
    });

    return jsonCreated(serializeEmployee(employee));
  } catch (error) {
    return handleApiError(error);
  }
}
