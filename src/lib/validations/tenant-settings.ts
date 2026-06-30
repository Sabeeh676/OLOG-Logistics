import { z } from "zod";

export const updateTenantSettingsSchema = z.object({
  clockInRadius: z.number().int().min(25).max(5000).optional(),
  allowMobileClockIn: z.boolean().optional(),
  blockOutOfBounds: z.boolean().optional(),
  liveGpsEnabled: z.boolean().optional(),
  holidayPayMultiplier: z.number().min(1).max(3).optional(),
  timesheetAutoApprove: z.boolean().optional(),
  defaultPayrollFormat: z
    .enum(["STANDARD", "ADP", "GUSTO", "QUICKBOOKS", "PAYCHEX"])
    .optional(),
  ssoGoogleEnabled: z.boolean().optional(),
  ssoMicrosoftEnabled: z.boolean().optional(),
  requireOnboardingComplete: z.boolean().optional(),
  requireSchedulePublish: z.boolean().optional(),
});
