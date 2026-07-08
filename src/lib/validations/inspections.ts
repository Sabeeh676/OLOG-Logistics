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

const optionalChecklistShape = Object.fromEntries(
  INSPECTION_CHECKLIST_ITEMS.map((item) => [item.key, z.boolean().optional()])
) as Record<InspectionChecklistKey, z.ZodOptional<z.ZodBoolean>>;

export const submitInspectionSchema = z
  .object({
    vehicleId: z.string().uuid(),
    inspectionType: z.enum(["PRE_TRIP", "POST_TRIP", "NEW_VEHICLE"]),
    brakesOk: z.boolean().optional().default(true),
    fuelLevel: z.enum(GAS_LEVEL_VALUES).optional().default("FULL"),
    mileage: z.number().int().min(0).optional(),
    defectNotes: z.string().max(5000).optional(),
    defectPhotos: z.array(imageDataUrl).max(MAX_INSPECTION_PHOTOS).optional(),
    dashLightsOn: z.boolean().optional().default(false),
    dashLightsNotes: z.string().max(2000).optional(),
    ...optionalChecklistShape,
  })
  .superRefine((value, ctx) => {
    if (value.inspectionType === "PRE_TRIP" || value.inspectionType === "NEW_VEHICLE") {
      if (value.mileage == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            value.inspectionType === "NEW_VEHICLE"
              ? "Mileage is required for new vehicle intake."
              : "Mileage is required for pre-trip inspections.",
          path: ["mileage"],
        });
      }
    }

    if (value.inspectionType !== "NEW_VEHICLE") {
      for (const item of INSPECTION_CHECKLIST_ITEMS) {
        if (typeof value[item.key] !== "boolean") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Complete the full inspection checklist.",
            path: [item.key],
          });
        }
      }
    }

    if (value.dashLightsOn && !value.dashLightsNotes?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Describe which dash warning lights are on.",
        path: ["dashLightsNotes"],
      });
    }
  });

export type SubmitInspectionInput = z.infer<typeof submitInspectionSchema>;
