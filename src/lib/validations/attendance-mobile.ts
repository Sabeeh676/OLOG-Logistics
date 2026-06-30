import { z } from "zod";

export const mobilePunchSchema = z.object({
  shiftId: z.string().uuid().optional(),
  timestamp: z.string().datetime().optional(),
  clientRequestId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const mobileClockSchema = mobilePunchSchema.extend({
  shiftId: z.string().uuid(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
