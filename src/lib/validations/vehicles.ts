import { z } from "zod";
import { isValidVin, normalizeVin } from "@/lib/vehicles/scan";
import { normalizeVehicleUnitNumber } from "@/lib/vehicles/codes";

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

/** 1–6 alphanumeric Vehicle IDs (e.g. OLOG1, OLOG2). Empty → auto-assign. */
const unitNumberSchema = z
  .string()
  .trim()
  .transform((value) => (value ? normalizeVehicleUnitNumber(value) : ""))
  .refine((value) => value === "" || /^[A-Z0-9]{1,6}$/.test(value), {
    message: "Vehicle ID must be 1–6 letters or numbers (e.g. OLOG1, OLOG2).",
  })
  .transform((value) => (value === "" ? undefined : value));

export const createVehicleSchema = z.object({
  unitNumber: unitNumberSchema.optional(),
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
  // Allow keeping a legacy unit number unchanged; new values must be 1–6 alnum.
  unitNumber: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((value) =>
      value === undefined || value === ""
        ? undefined
        : normalizeVehicleUnitNumber(value)
    ),
});

export const vehicleLookupSchema = z.object({
  q: z.string().min(1, "Scan value is required").max(120),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
