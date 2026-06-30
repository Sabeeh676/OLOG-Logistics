import { z } from "zod";

const uuid = z.string().uuid();

const periodStart = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
  .optional();

export const generateTimesheetSchema = z.object({
  employeeId: uuid.optional(),
  periodStart,
});

export const listTimesheetsQuerySchema = z.object({
  status: z
    .enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "EXPORTED"])
    .optional(),
});

export const reviewTimesheetSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionNote: z.string().optional(),
});
