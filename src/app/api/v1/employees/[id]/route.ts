import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import {
  assertValidEmployeeCode,
  isValidEmployeeCode,
  normalizeEmployeeCode,
} from "@/lib/employees/codes";
import { serializeEmployee } from "@/lib/employees/types";
import { employeeActiveRoutesInclude } from "@/lib/employees/queries";
import { syncUserFromEmployee } from "@/lib/users/provision-user";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { updateEmployeeSchema } from "@/lib/validations";
import type { Prisma } from "@/generated/prisma/client";

type RouteContext = { params: Promise<{ id: string }> };

const employeeDetailInclude = {
  department: true,
  certifications: true,
  supervisor: true,
  user: {
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
    },
  },
} as const;

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.view", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId },
      include: employeeDetailInclude,
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    return jsonOk(serializeEmployee(employee));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    await ensureWorkforceSchedulingSchema();
    const body = updateEmployeeSchema.parse(await request.json());

    const existing = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Employee not found");
    }

    let nextEmployeeCode: string | undefined;
    if (body.employeeCode !== undefined) {
      const normalized = normalizeEmployeeCode(body.employeeCode);
      const current = normalizeEmployeeCode(existing.employeeCode);
      if (normalized !== current) {
        nextEmployeeCode = assertValidEmployeeCode(normalized);
      } else if (!isValidEmployeeCode(existing.employeeCode)) {
        // Keep legacy EMP-U* (etc.) unchanged until an admin sets a new short ID.
        nextEmployeeCode = existing.employeeCode;
      } else {
        nextEmployeeCode = normalized;
      }
    }

    const employee = await prisma.employee.update({
      where: { id },
      data: {
        employeeCode: nextEmployeeCode,
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email?.trim().toLowerCase(),
        phone: body.phone,
        role: body.role,
        position: body.position,
        jobRole: body.jobRole === null ? null : body.jobRole,
        departmentId: body.departmentId,
        supervisorId: body.supervisorId,
        driverLicense: body.driverLicense,
        certificationAlerts: body.certificationAlerts as
          | Prisma.InputJsonValue
          | undefined,
        hireDate: body.hireDate ? new Date(body.hireDate) : undefined,
        licenseExpiration: body.licenseExpiration
          ? new Date(`${body.licenseExpiration}T00:00:00.000Z`)
          : body.licenseExpiration === ""
            ? null
            : undefined,
        hourlyRate: body.hourlyRate,
        overtimeRate: body.overtimeRate,
        payrollId: body.payrollId === "" ? null : body.payrollId,
      },
      include: employeeDetailInclude,
    });

    await syncUserFromEmployee(tenantId, employee);

    const refreshed = await prisma.employee.findUniqueOrThrow({
      where: { id },
      include: employeeDetailInclude,
    });

    return jsonOk(serializeEmployee(refreshed));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const existing = await prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Employee not found");
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id },
        data: { isActive: false },
      });

      if (existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { isActive: false },
        });
      }
    });

    return jsonOk({ id, deactivated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
