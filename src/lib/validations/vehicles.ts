import { z } from "zod";

const uuid = z.string().uuid();

const vehicleStatusEnum = z.enum(["ACTIVE", "OUT_OF_SERVICE", "MAINTENANCE"]);

const optionalDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
  .optional()
  .or(z.literal(""));

export const createVehicleSchema = z.object({
  unitNumber: z.string().min(1).optional(),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1900).max(2100),
  licensePlate: z.string().min(1),
  vin: z.string().optional(),
  status: vehicleStatusEnum.default("ACTIVE"),
  insuranceExpiration: optionalDateString,
});

export const updateVehicleSchema = createVehicleSchema.partial();

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
