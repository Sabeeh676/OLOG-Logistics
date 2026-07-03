import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { COMMUNICATIONS_READ_ROLES } from "@/lib/auth/communications-auth";
import { assertConversationMember } from "@/lib/communications/direct-chat";
import {
  addConversationMembers,
  getConversationForTenant,
  removeConversationMember,
} from "@/lib/communications/group-chat";
import { serializeConversationDetail } from "@/lib/communications/serialize-conversation";
import { ensureCommunicationsSchema } from "@/lib/db/ensure-communications-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { conversationMembersSchema } from "@/lib/validations/communications";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const { id } = await context.params;
    const body = conversationMembersSchema.parse(await request.json());

    await assertConversationMember(tenantId, id, session.user.id);
    await addConversationMembers(
      tenantId,
      id,
      session.user.role,
      body.memberUserIds
    );

    const conversation = await getConversationForTenant(tenantId, id);
    return jsonOk(
      serializeConversationDetail(conversation, session.user.id, session.user.role)
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const { id } = await context.params;
    const userId = new URL(request.url).searchParams.get("userId");

    if (!userId) {
      throw new ApiError(400, "userId query parameter is required.");
    }

    await assertConversationMember(tenantId, id, session.user.id);
    await removeConversationMember(
      tenantId,
      id,
      session.user.id,
      session.user.role,
      userId
    );

    const conversation = await getConversationForTenant(tenantId, id);
    return jsonOk(
      serializeConversationDetail(conversation, session.user.id, session.user.role)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
