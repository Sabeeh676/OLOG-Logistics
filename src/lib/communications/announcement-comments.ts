import { ApiError } from "@/lib/api/errors";
import { resolveUserDisplayName } from "@/lib/communications/types";
import type { UserRole } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

const authorInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export type AnnouncementCommentRecord = {
  id: string;
  announcementId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  isMine: boolean;
};

export function serializeAnnouncementComment(
  comment: {
    id: string;
    announcementId: string;
    authorId: string;
    content: string;
    createdAt: Date;
    author: {
      email: string;
      role: UserRole;
      employee?: {
        firstName: string;
        lastName: string;
        employeeCode: string;
      } | null;
    };
  },
  currentUserId: string
): AnnouncementCommentRecord {
  return {
    id: comment.id,
    announcementId: comment.announcementId,
    authorId: comment.authorId,
    authorName: resolveUserDisplayName(comment.author),
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    isMine: comment.authorId === currentUserId,
  };
}

export async function listAnnouncementComments(
  tenantId: string,
  announcementId: string,
  currentUserId: string
): Promise<AnnouncementCommentRecord[]> {
  const announcement = await prisma.announcement.findFirst({
    where: { id: announcementId, tenantId },
  });

  if (!announcement) {
    throw new ApiError(404, "Announcement not found.");
  }

  const comments = await prisma.announcementComment.findMany({
    where: { tenantId, announcementId },
    include: { author: { include: authorInclude } },
    orderBy: { createdAt: "asc" },
  });

  return comments.map((comment) =>
    serializeAnnouncementComment(comment, currentUserId)
  );
}

export async function createAnnouncementComment(
  tenantId: string,
  announcementId: string,
  authorId: string,
  content: string
): Promise<AnnouncementCommentRecord> {
  const announcement = await prisma.announcement.findFirst({
    where: { id: announcementId, tenantId },
  });

  if (!announcement) {
    throw new ApiError(404, "Announcement not found.");
  }

  if (!announcement.commentsEnabled) {
    throw new ApiError(
      403,
      "This notice channel is read-only. Employees cannot post comments."
    );
  }

  const comment = await prisma.announcementComment.create({
    data: withTenant(tenantId, {
      announcementId,
      authorId,
      content: content.trim(),
    }),
    include: { author: { include: authorInclude } },
  });

  return serializeAnnouncementComment(comment, authorId);
}
