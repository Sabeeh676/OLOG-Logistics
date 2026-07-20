import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { employeeListInclude } from "@/lib/employees/queries";
import { listTenantEmployeesForDisplay } from "@/lib/employees/list-employees";
import { serializeEmployee } from "@/lib/employees/types";
import {
  allocateNextEmployeeCode,
  assertValidEmployeeCode,
} from "@/lib/employees/codes";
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
import { requirePermission } from "@/lib/security/require-permission";
import type { Prisma } from "@/generated/prisma/client";

const employeeListQueryInclude = {
  department: true,
  certifications: true,
  ...employeeListInclude,
} as const;

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.view", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();

    const employees = await listTenantEmployeesForDisplay(tenantId);

    return jsonOk(employees);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const body = createEmployeeSchema.parse(await request.json());

    const employeeCode = body.employeeCode
      ? assertValidEmployeeCode(body.employeeCode)
      : undefined;

    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data: withTenant(tenantId, {
          employeeCode:
            employeeCode ?? (await allocateNextEmployeeCode(tenantId, tx)),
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
        include: employeeListQueryInclude,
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
