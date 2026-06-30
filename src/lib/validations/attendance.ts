import { z } from "zod";

export const timePunchTypeSchema = z.enum([
  "CLOCK_IN",
  "CLOCK_OUT",
  "BREAK_START",
  "BREAK_END",
]);

export const createTimePunchSchema = z.object({
  type: timePunchTypeSchema,
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  shiftId: z.string().uuid().optional(),
});

export const listTimePunchesQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const attendanceSummaryQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format")
    .optional(),
});
