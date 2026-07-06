import { z } from "zod";
import { isChatAccentColorSlug } from "@/lib/communications/chat-colors";

export const createMessageSchema = z.object({
  conversationId: z.string().uuid(),
  content: z.string().min(1, "Message cannot be empty").max(5000),
});

export const openDirectConversationSchema = z.object({
  kind: z.literal("direct").optional().default("direct"),
  targetUserId: z.string().uuid(),
});

export const createGroupConversationSchema = z.object({
  kind: z.literal("group"),
  name: z.string().min(1, "Group name is required").max(120),
  memberUserIds: z.array(z.string().uuid()).min(1, "Select at least one member"),
  membersLocked: z.boolean().optional(),
});

export const updateConversationSchema = z.object({
  membersLocked: z.boolean().optional(),
  accentColor: z
    .union([z.string(), z.null()])
    .optional()
    .refine(
      (value) => value === undefined || value === null || isChatAccentColorSlug(value),
      "Invalid accent color"
    ),
});

export const conversationMembersSchema = z.object({
  memberUserIds: z.array(z.string().uuid()).min(1, "Select at least one member"),
});

export const openLocationConversationSchema = z.object({
  kind: z.literal("location"),
  locationId: z.string().uuid(),
});

export const createConversationSchema = z.discriminatedUnion("kind", [
  createGroupConversationSchema,
  openLocationConversationSchema,
  z.object({
    kind: z.literal("direct"),
    targetUserId: z.string().uuid(),
  }),
]);

export const createAnnouncementSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  content: z.string().min(1, "Content is required").max(10000),
  scope: z.enum(["COMPANY_WIDE", "DEPARTMENT", "LOCATION", "TEAM"]).optional(),
  targetRefId: z.string().uuid().optional(),
  expiresAt: z.string().datetime().optional(),
  /** When false, creates a one-way notice channel (no employee comments). */
  commentsEnabled: z.boolean().optional(),
  isNotice: z.boolean().optional(),
});

export const createAnnouncementCommentSchema = z.object({
  content: z.string().min(1, "Comment cannot be empty").max(2000),
});

export const copyWeekShiftsSchema = z.object({
  sourceWeekStart: z.string().min(1),
  targetWeekStart: z.string().min(1),
});

export const bulkApproveTimesheetsSchema = z.object({
  timesheetIds: z.array(z.string().uuid()).optional(),
});
