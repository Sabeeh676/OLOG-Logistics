import { z } from "zod";

const csvRowRecord = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]));

export const bulkVehicleImportSchema = z.object({
  fileName: z.string().optional(),
  rows: z
    .array(csvRowRecord)
    .min(1, "At least one vehicle row is required")
    .max(500, "Maximum 500 rows per import"),
});

export type BulkVehicleImportInput = z.infer<typeof bulkVehicleImportSchema>;
