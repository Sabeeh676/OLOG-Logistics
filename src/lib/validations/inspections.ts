import { z } from "zod";

const imageDataUrl = z
  .string()
  .regex(
    /^data:image\/(png|jpeg)(;base64)?,[\s\S]+/,
    "Photos must be PNG or JPEG images."
  );

export const MAX_INSPECTION_PHOTOS = 5;

export const submitInspectionSchema = z.object({
  vehicleId: z.string().uuid(),
  inspectionType: z.enum(["PRE_TRIP", "POST_TRIP"]),
  tiresOk: z.boolean(),
  brakesOk: z.boolean(),
  lightsOk: z.boolean(),
  fluidsOk: z.boolean(),
  fuelLevel: z.string().optional(),
  mileage: z.number().int().min(0).optional(),
  defectNotes: z.string().max(5000).optional(),
  defectPhotos: z.array(imageDataUrl).max(MAX_INSPECTION_PHOTOS).optional(),
});
