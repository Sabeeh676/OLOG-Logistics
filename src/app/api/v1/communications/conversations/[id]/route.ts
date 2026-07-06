import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireCommunicationsReadAccess } from "@/lib/security/communications-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { assertConversationMember } from "@/lib/communications/direct-chat";
import {
  getConversationForTenant,
} from "@/lib/communications/group-chat";
import { canManageConversationMembers } from "@/lib/communications/permissions";
import { serializeConversationDetail } from "@/lib/communications/serialize-conversation";
import { ensureCommunicationsSchema } from "@/lib/db/ensure-communications-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateConversationSchema } from "@/lib/validations/communications";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireCommunicationsReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const { id } = await context.params;

    await assertConversationMember(tenantId, id, session.user.id);
    const conversation = await getConversationForTenant(tenantId, id);

    return jsonOk(
      serializeConversationDetail(conversation, session.user.id, session.user.role)
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireCommunicationsReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const { id } = await context.params;
    const body = updateConversationSchema.parse(await request.json());

    await assertConversationMember(tenantId, id, session.user.id);
    const existing = await getConversationForTenant(tenantId, id);

    if (body.accentColor !== undefined) {
      await prisma.conversationMember.updateMany({
        where: {
          tenantId,
          conversationId: id,
          userId: session.user.id,
        },
        data: { accentColor: body.accentColor },
      });
    }

    if (body.membersLocked !== undefined) {
      if (existing.type === "DIRECT") {
        throw new ApiError(400, "Direct conversations cannot be updated.");
      }

      if (existing.systemKey) {
        throw new ApiError(400, "System channels cannot be reconfigured.");
      }

      if (!canManageConversationMembers(session.user.role, existing)) {
        throw new ApiError(
          403,
          "Only administrators and supervisors can change membership settings."
        );
      }

      await prisma.conversation.update({
        where: { id },
        data: {
          membersLocked: body.membersLocked,
        },
      });
    }

    const conversation = await getConversationForTenant(tenantId, id);

    return jsonOk(
      serializeConversationDetail(conversation, session.user.id, session.user.role)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
