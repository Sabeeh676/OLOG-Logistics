import { z } from "zod";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

export const createCompanyHolidaySchema = z.object({
  name: z.string().trim().min(1, "Holiday name is required").max(120),
  date: dateString,
  isActive: z.boolean().optional(),
});

export const updateCompanyHolidaySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  date: dateString.optional(),
  isActive: z.boolean().optional(),
});
