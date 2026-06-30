import { z } from "zod";

export const createShiftTemplateSchema = z.object({
  name: z.string().min(1).max(120),
  locationId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/),
  breakMinutes: z.number().int().min(0).max(480).optional(),
  notes: z.string().max(500).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
});

export const applyShiftTemplateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  assignedEmployeeId: z.string().uuid().nullable().optional(),
  isOpen: z.boolean().optional(),
});
