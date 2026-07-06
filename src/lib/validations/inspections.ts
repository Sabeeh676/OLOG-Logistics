import { z } from "zod";
import { GAS_LEVEL_VALUES } from "@/lib/inspections/fuel-level";
import {
  INSPECTION_CHECKLIST_ITEMS,
  type InspectionChecklistKey,
} from "@/lib/inspections/checklist";

const imageDataUrl = z
  .string()
  .regex(
    /^data:image\/(png|jpeg)(;base64)?,[\s\S]+/,
    "Photos must be PNG or JPEG images."
  );

export const MAX_INSPECTION_PHOTOS = 5;

const checklistShape = Object.fromEntries(
  INSPECTION_CHECKLIST_ITEMS.map((item) => [item.key, z.boolean()])
) as Record<InspectionChecklistKey, z.ZodBoolean>;

export const submitInspectionSchema = z
  .object({
    vehicleId: z.string().uuid(),
    inspectionType: z.enum(["PRE_TRIP", "POST_TRIP"]),
    brakesOk: z.boolean().optional().default(true),
    fuelLevel: z.enum(GAS_LEVEL_VALUES),
    mileage: z.number().int().min(0).optional(),
    defectNotes: z.string().max(5000).optional(),
    defectPhotos: z.array(imageDataUrl).max(MAX_INSPECTION_PHOTOS).optional(),
    dashLightsOn: z.boolean().optional().default(false),
    dashLightsNotes: z.string().max(2000).optional(),
    ...checklistShape,
  })
  .superRefine((value, ctx) => {
    if (value.dashLightsOn && !value.dashLightsNotes?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Describe which dash warning lights are on.",
        path: ["dashLightsNotes"],
      });
    }
  });

export type SubmitInspectionInput = z.infer<typeof submitInspectionSchema>;
