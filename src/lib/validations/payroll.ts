import { z } from "zod";
import { PAYROLL_EXPORT_FORMATS } from "@/lib/payroll/types";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

export const payrollExportSchema = z.object({
  periodStart: dateKey,
  periodEnd: dateKey,
  format: z.enum(PAYROLL_EXPORT_FORMATS).default("STANDARD"),
});

export type PayrollExportInput = z.infer<typeof payrollExportSchema>;

export const payrollPreviewQuerySchema = z.object({
  periodStart: dateKey,
  periodEnd: dateKey,
  format: z.enum(PAYROLL_EXPORT_FORMATS).optional(),
});
