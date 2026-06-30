import { z } from "zod";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

export const createLeaveRequestSchema = z.object({
  leaveType: z.enum(["VACATION", "SICK", "PTO", "PERSONAL", "UNPAID"]),
  startDate: dateKey,
  endDate: dateKey,
  reason: z.string().max(2000).optional(),
});

export const listLeaveQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export const reviewLeaveRequestSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionNote: z.string().optional(),
});
