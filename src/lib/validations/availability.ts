import { z } from "zod";

export const createAvailabilitySchema = z.object({
  employeeId: z.string().uuid().optional(),
  kind: z.enum(["UNAVAILABLE", "PREFERRED"]).optional(),
  isRecurring: z.boolean(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  specificDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  notes: z.string().max(500).optional(),
});
