import { z } from "zod";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

export const reportDateRangeSchema = z
  .object({
    startDate: dateKey,
    endDate: dateKey,
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: "endDate must be on or after startDate",
    path: ["endDate"],
  });

export const reportFormatSchema = z.object({
  format: z.enum(["json", "csv"]).optional().default("json"),
});

const optionalUuid = z
  .string()
  .uuid()
  .optional()
  .or(z.literal("").transform(() => undefined))
  .or(z.null().transform(() => undefined))
  .optional();

export const reportScopeSchema = z.object({
  locationId: optionalUuid,
  departmentId: optionalUuid,
});

export type ReportScopeInput = z.infer<typeof reportScopeSchema>;
