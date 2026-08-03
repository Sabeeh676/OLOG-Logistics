import { z } from "zod";
import { SHIFT_DUTY_TYPE_VALUES } from "@/lib/shifts/shift-types";

const uuid = z.string().uuid();

const shiftStatusEnum = z.enum(["UNASSIGNED", "ASSIGNED", "COMPLETED", "CANCELLED"]);

const schedulingAcknowledgmentEnum = z.enum([
  "OVER_40_HOURS",
  "OVER_4_DAYS_IN_WEEK",
]);

export const createShiftSchema = z.object({
  startTime: z.string().min(1, "Start time is required"),
  endTime: z.string().min(1, "End time is required"),
  assignedEmployeeId: uuid.optional().nullable(),
  locationId: uuid.optional().nullable(),
  location: z.string().optional(),
  notes: z.string().optional(),
  shiftType: z.enum(SHIFT_DUTY_TYPE_VALUES).optional(),
  status: shiftStatusEnum.optional(),
  isOpen: z.boolean().optional(),
  breakMinutes: z.number().int().min(0).optional(),
  schedulingAcknowledgments: z.array(schedulingAcknowledgmentEnum).optional(),
});

export const updateShiftSchema = createShiftSchema.partial();

export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;
