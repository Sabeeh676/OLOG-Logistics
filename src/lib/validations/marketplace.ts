import { z } from "zod";

export const updateShiftClaimSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "WITHDRAWN"]),
});

export const createShiftClaimSchema = z.object({
  shiftId: z.string().uuid(),
  notes: z.string().optional(),
});
