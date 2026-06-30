import { z } from "zod";

export const submitInspectionSchema = z.object({
  vehicleId: z.string().uuid(),
  inspectionType: z.enum(["PRE_TRIP", "POST_TRIP"]),
  tiresOk: z.boolean(),
  brakesOk: z.boolean(),
  lightsOk: z.boolean(),
  fluidsOk: z.boolean(),
  fuelLevel: z.string().optional(),
  mileage: z.number().int().min(0).optional(),
  defectNotes: z.string().optional(),
});
