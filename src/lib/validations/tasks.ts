import { z } from "zod";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

const uuid = z.string().uuid();

const imageDataUrl = z
  .string()
  .regex(
    /^data:image\/(png|jpeg|svg\+xml)(;base64)?,[\s\S]+/,
    "Images must be PNG, JPEG, or SVG data URLs."
  );

export const createTaskSchema = z
  .object({
    assigneeId: uuid,
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    dueDate: dateKey.optional(),
    shiftId: uuid.optional(),
    recurrenceType: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY"]).optional(),
    recurrenceEndDate: dateKey.optional(),
  })
  .superRefine((value, ctx) => {
    const recurrence = value.recurrenceType ?? "NONE";
    if (recurrence !== "NONE" && !value.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Due date is required for recurring tasks.",
        path: ["dueDate"],
      });
    }
  });

export const listTasksQuerySchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  assigneeId: uuid.optional(),
});

export const updateTaskSchema = z.object({
  assigneeId: uuid.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  dueDate: dateKey.nullable().optional(),
  shiftId: uuid.nullable().optional(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  completionNotes: z.string().trim().max(2000).nullable().optional(),
});

export const updateOwnTaskStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED"]),
  completionNotes: z.string().trim().max(2000).optional(),
});

export const completeTaskSchema = z.object({
  completionNotes: z.string().trim().max(2000).optional(),
  signatureDataUrl: imageDataUrl.optional(),
  photos: z.array(imageDataUrl).max(5).optional(),
});
