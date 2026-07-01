import { z } from "zod";

const uuid = z.string().uuid();

const routeStatusEnum = z.enum(["PENDING", "EN_ROUTE", "DELIVERED", "CANCELLED"]);

export const createRouteSchema = z.object({
  routeNumber: z.string().min(1).optional(),
  origin: z.string().min(1, "Origin is required"),
  destination: z.string().min(1, "Destination is required"),
  driverId: uuid.optional().nullable(),
  vehicleId: uuid.optional().nullable(),
  notes: z.string().optional(),
  scheduledStartAt: z.string().min(1, "Start date and time are required"),
  scheduledEndAt: z.string().min(1, "End date and time are required"),
  status: routeStatusEnum.default("PENDING"),
});

export const updateRouteSchema = createRouteSchema.partial();

export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
