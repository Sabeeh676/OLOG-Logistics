import { z } from "zod";
import { isValidVin, normalizeVin } from "@/lib/vehicles/scan";
import { normalizeVehicleUnitNumber } from "@/lib/vehicles/codes";

const vehicleStatusEnum = z.enum([
  "ACTIVE",
  "GROUNDED_ACTIVE",
  "GROUNDED_INACTIVE",
  "OUT_OF_SERVICE",
  "MAINTENANCE",
]);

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

function refineStatusReasonDates(
  data: {
    status?: z.infer<typeof vehicleStatusEnum>;
    statusReason?: string;
    statusStartAt?: string;
  },
  ctx: z.RefinementCtx,
  options?: { requireNote: boolean }
) {
  if (!data.status) return;

  const needsDatedReason =
    data.status === "GROUNDED_ACTIVE" ||
    data.status === "GROUNDED_INACTIVE" ||
    data.status === "OUT_OF_SERVICE" ||
    data.status === "MAINTENANCE";

  if (options?.requireNote || needsDatedReason) {
    if (!data.statusReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a note explaining this vehicle state.",
        path: ["statusReason"],
      });
    }
  }

  if (needsDatedReason && !data.statusStartAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Enter the status start date.",
      path: ["statusStartAt"],
    });
  }
}

const vehicleFields = z.object({
  unitNumber: unitNumberSchema.optional(),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1900).max(2100),
  licensePlate: z.string().min(1),
  vin: vinSchema,
  status: vehicleStatusEnum.default("ACTIVE"),
  statusReason: z.string().trim().max(500).optional().or(z.literal("")),
  statusStartAt: optionalDateString,
  statusEndAt: optionalDateString,
  onboardedAt: optionalDateString,
  offboardedAt: optionalDateString,
  inServiceAt: optionalDateString,
  vendorName: z.string().trim().max(200).optional().or(z.literal("")),
  insuranceExpiration: optionalDateString,
  maintenanceProfileId: z.string().uuid().nullable().optional(),
  baselineMileage: z.number().int().min(0).optional(),
});

export const createVehicleSchema = vehicleFields.superRefine((data, ctx) =>
  refineStatusReasonDates(data, ctx, { requireNote: true })
);

export const updateVehicleSchema = vehicleFields
  .partial()
  .extend({
    vin: vinSchema.optional(),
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
  })
  .superRefine((data, ctx) =>
    refineStatusReasonDates(data, ctx, { requireNote: Boolean(data.status) })
  );

export const deactivateVehicleSchema = z.object({
  note: z.string().trim().min(1, "Enter a note explaining deactivation.").max(500),
  offboardedAt: optionalDateString,
});

export const vehicleLookupSchema = z.object({
  q: z.string().min(1, "Scan value is required").max(120),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

/** Parse optional YYYY-MM-DD into a Date, or null when cleared. */
export function parseOptionalDateInput(
  value: string | undefined | null
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return new Date(`${value}T00:00:00.000Z`);
}
