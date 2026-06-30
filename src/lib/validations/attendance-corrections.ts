import { z } from "zod";

export const createTimecardCorrectionSchema = z.object({
  requestedType: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  requestedTime: z.string().datetime({ message: "Invalid date/time." }),
  reason: z.string().trim().min(3).max(2000),
  timePunchId: z.string().uuid().optional(),
  shiftId: z.string().uuid().optional(),
  timesheetId: z.string().uuid().optional(),
});

export const listTimecardCorrectionsQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export const reviewTimecardCorrectionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionNote: z.string().trim().max(2000).optional(),
});
