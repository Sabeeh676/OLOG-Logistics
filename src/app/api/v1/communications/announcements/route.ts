import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireAnyPermission, requirePermission } from "@/lib/security/require-permission";
import { serializeAnnouncement } from "@/lib/communications/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createAnnouncementSchema } from "@/lib/validations/communications";
import { notifyAnnouncementPublished } from "@/lib/push/announcements";

const authorInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export async function GET() {
  try {
    await requireAnyPermission([
      "communications.participate",
      "communications.post",
    ]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const now = new Date();
    const announcements = await prisma.announcement.findMany({
      where: {
        tenantId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        readReceipts: true,
        author: { include: authorInclude },
        _count: { select: { comments: true } },
      },
      orderBy: { publishedAt: "desc" },
    });

    return jsonOk(
      announcements.map((announcement) =>
        serializeAnnouncement(announcement, session.user.id)
      )
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("communications.post");
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const body = createAnnouncementSchema.parse(await request.json());

    const announcement = await prisma.announcement.create({
      data: withTenant(tenantId, {
        authorId: session.user.id,
        title: body.title.trim(),
        content: body.content.trim(),
        scope: body.scope ?? "COMPANY_WIDE",
        targetRefId: body.targetRefId,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
        commentsEnabled:
          body.isNotice === true
            ? false
            : body.commentsEnabled ?? true,
      }),
      include: {
        readReceipts: true,
        author: { include: authorInclude },
        _count: { select: { comments: true } },
      },
    });

    notifyAnnouncementPublished({
      tenantId,
      authorUserId: session.user.id,
      title: announcement.title,
      content: announcement.content,
    });

    return jsonCreated(serializeAnnouncement(announcement, session.user.id));
  } catch (error) {
    return handleApiError(error);
  }
}
