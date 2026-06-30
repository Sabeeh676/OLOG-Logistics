import { z } from "zod";

const coordinate = z.number().min(-180).max(180);

export const createLocationSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  address: z.string().trim().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: coordinate.optional().nullable(),
  geofenceRadiusMeters: z.number().int().min(25).max(5000).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateLocationSchema = createLocationSchema.partial();
