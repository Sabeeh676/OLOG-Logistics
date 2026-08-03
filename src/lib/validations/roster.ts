import { z } from "zod";

const rosterBlockTypeSchema = z.enum([
  "STANDARD_PARCEL",
  "BACKUP",
  "TRAINING",
  "TRAINEE_OR",
  "TRAINER_OR",
  "TRAINING_CL",
  "OFF",
  "UNAVAILABLE",
  "DISPATCH",
]);

export const rosterWeekQuerySchema = z.object({
  weekStart: z.string().min(1),
});

export const upsertRosterAssignmentSchema = z.object({
  weekStart: z.string().min(1),
  employeeId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  blockType: rosterBlockTypeSchema.nullable(),
  note: z.string().max(200).nullable().optional(),
});

export const publishRosterWeekSchema = z.object({
  weekStart: z.string().min(1),
});

export const copyRosterWeekSchema = z.object({
  sourceWeekStart: z.string().min(1),
  targetWeekStart: z.string().min(1),
});
