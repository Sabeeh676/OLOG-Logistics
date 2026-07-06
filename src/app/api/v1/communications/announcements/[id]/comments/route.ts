import { handleApiError } from "@/lib/api/errors";
import { requireCommunicationsReadAccess, requireCommunicationsWriteAccess } from "@/lib/security/communications-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  createAnnouncementComment,
  listAnnouncementComments,
} from "@/lib/communications/announcement-comments";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createAnnouncementCommentSchema } from "@/lib/validations/communications";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireCommunicationsReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id: announcementId } = await context.params;

    const comments = await listAnnouncementComments(
      tenantId,
      announcementId,
      session.user.id
    );

    return jsonOk(comments);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireCommunicationsWriteAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id: announcementId } = await context.params;
    const body = createAnnouncementCommentSchema.parse(await request.json());

    const comment = await createAnnouncementComment(
      tenantId,
      announcementId,
      session.user.id,
      body.content
    );

    return jsonCreated(comment);
  } catch (error) {
    return handleApiError(error);
  }
}
