import { z } from "zod";
import { WORK_SHIFT_TYPE_VALUES } from "@/lib/shifts/shift-types";
import { isValidTimeZone } from "@/lib/time-zone";

const uuid = z.string().uuid();

const timeString = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Use HH:mm format (e.g. 08:00)");

const workScheduleFields = z.object({
  employeeId: uuid,
  daysOfWeek: z
    .array(z.number().int().min(0).max(6))
    .min(1, "Select at least one day"),
  startTime: timeString,
  endTime: timeString,
  timeZone: z
    .string()
    .max(100)
    .refine(isValidTimeZone, "Use a valid IANA time zone.")
    .optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
  shiftType: z.enum(WORK_SHIFT_TYPE_VALUES).optional(),
  weeksAhead: z.number().int().min(1).max(26).optional(),
});

export const createWorkScheduleSchema = workScheduleFields.refine(
  (data) => {
    const [sh, sm] = data.startTime.split(":").map(Number);
    const [eh, em] = data.endTime.split(":").map(Number);
    return eh * 60 + em > sh * 60 + sm;
  },
  { message: "End time must be after start time.", path: ["endTime"] }
);

export const updateWorkScheduleSchema = workScheduleFields.partial();

export type CreateWorkScheduleInput = z.infer<typeof createWorkScheduleSchema>;
