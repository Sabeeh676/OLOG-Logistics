import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { COMMUNICATIONS_READ_ROLES } from "@/lib/auth/communications-auth";
import { resolveUserDisplayName, type ChatContactRecord } from "@/lib/communications/types";
import { findDirectConversation } from "@/lib/communications/direct-chat";
import { formatFullName } from "@/lib/employees/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";

/** Lists employees/supervisors available for direct messaging. */
export async function GET() {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employees = await prisma.employee.findMany({
      where: { tenantId, isActive: true },
      include: {
        user: {
          include: {
            employee: {
              select: {
                firstName: true,
                lastName: true,
                employeeCode: true,
              },
            },
          },
        },
      },
      orderBy: [{ role: "asc" }, { lastName: "asc" }],
    });

    const contacts: ChatContactRecord[] = [];

    for (const employee of employees) {
      const userId = employee.userId;
      if (userId === session.user.id) continue;

      let conversationId: string | null = null;
      if (userId) {
        const conversation = await findDirectConversation(
          tenantId,
          session.user.id,
          userId
        );
        conversationId = conversation?.id ?? null;
      }

      contacts.push({
        userId,
        employeeId: employee.id,
        name: formatFullName(employee.firstName, employee.lastName),
        email: employee.email,
        role: employee.role,
        employeeCode: employee.employeeCode,
        canMessage: Boolean(userId),
        conversationId,
      });
    }

    const orphanUsers = await prisma.user.findMany({
      where: {
        tenantId,
        isActive: true,
        id: { not: session.user.id },
        employee: null,
      },
      include: {
        employee: {
          select: {
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
        },
      },
    });

    for (const user of orphanUsers) {
      const conversation = await findDirectConversation(
        tenantId,
        session.user.id,
        user.id
      );

      contacts.push({
        userId: user.id,
        employeeId: user.id,
        name: resolveUserDisplayName(user),
        email: user.email,
        role: user.role,
        employeeCode: "—",
        canMessage: true,
        conversationId: conversation?.id ?? null,
      });
    }

    contacts.sort((a, b) => a.name.localeCompare(b.name));

    return jsonOk(contacts);
  } catch (error) {
    return handleApiError(error);
  }
}
