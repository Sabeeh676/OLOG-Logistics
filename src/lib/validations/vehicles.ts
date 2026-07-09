import { z } from "zod";
import { isValidVin, normalizeVin } from "@/lib/vehicles/scan";

const vehicleStatusEnum = z.enum(["ACTIVE", "OUT_OF_SERVICE", "MAINTENANCE"]);

const optionalDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
  .optional()
  .or(z.literal(""));

const vinSchema = z
  .string()
  .min(1, "VIN is required for inspection scans")
  .transform((value) => normalizeVin(value))
  .refine(isValidVin, "Enter a valid 17-character VIN");

export const createVehicleSchema = z.object({
  unitNumber: z.string().min(1).optional(),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1900).max(2100),
  licensePlate: z.string().min(1),
  vin: vinSchema,
  status: vehicleStatusEnum.default("ACTIVE"),
  insuranceExpiration: optionalDateString,
  maintenanceProfileId: z.string().uuid().nullable().optional(),
  baselineMileage: z.number().int().min(0).optional(),
});

export const updateVehicleSchema = createVehicleSchema.partial().extend({
  vin: vinSchema.optional(),
});

export const vehicleLookupSchema = z.object({
  q: z.string().min(1, "Scan value is required").max(120),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
