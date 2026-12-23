import { z } from "zod";

const stationSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  timezone: z.string().min(1),
});

const waveSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  timeIn: z.string().min(1),
  timeOut: z.string().min(1),
  stationCode: z.string().min(1),
});

export const patchOpsSettingsSchema = z
  .object({
    companyTimezone: z.string().min(1).optional(),
    stations: z.array(stationSchema).optional(),
    waves: z.array(waveSchema).optional(),
    amazon: z
      .object({
        companyId: z.string().optional(),
        dspCode: z.string().optional(),
        performanceUrl: z.string().optional(),
        confirmed: z.boolean().optional(),
      })
      .optional(),
    dailySync: z
      .object({
        enabled: z.boolean().optional(),
        startMode: z.enum(["first_sync", "auto_manager"]).optional(),
        notBeforeTime: z.string().optional(),
        enabledJobs: z.record(z.string(), z.boolean()).optional(),
        feedSpans: z
          .object({
            capacity_plan: z.number().int().min(1).max(28).optional(),
            weekly_roster: z.number().int().min(1).max(8).optional(),
            safety_da_daily: z.number().int().min(1).max(7).optional(),
            fleet_payment: z.number().int().min(1).max(12).optional(),
          })
          .optional(),
        reportTimes: z.array(z.string().min(4).max(8)).optional(),
        jobSchedules: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
      })
      .optional(),
    incidents: z
      .object({
        requireSameDay: z.boolean().optional(),
        formExpiresHours: z.number().int().min(1).max(720).optional(),
      })
      .optional(),
    vans: z
      .object({
        autoProposeOnImport: z.boolean().optional(),
        excludeGrounded: z.boolean().optional(),
        routeServiceTypeRules: z.array(z.record(z.string(), z.unknown())).optional(),
        vehicleTypeRules: z.array(z.record(z.string(), z.unknown())).optional(),
        ownershipPriority: z.array(z.string()).optional(),
        brandPriority: z.array(z.string()).optional(),
        affinityLearning: z.record(z.string(), z.unknown()).optional(),
        dvicMinSecondsDefault: z.number().optional(),
        dvicMinSecondsByClass: z.record(z.string(), z.number()).optional(),
      })
      .passthrough()
      .optional(),
    taskCategories: z.array(z.record(z.string(), z.unknown())).optional(),
    checklist: z
      .object({
        preShift: z.array(z.record(z.string(), z.unknown())).optional(),
        postShift: z.array(z.record(z.string(), z.unknown())).optional(),
      })
      .optional(),
    setupReviewed: z
      .object({
        performanceThresholds: z.boolean().optional(),
        documentSettings: z.boolean().optional(),
      })
      .optional(),
    hrStaffing: z.record(z.string(), z.unknown()).optional(),
    uniforms: z.record(z.string(), z.unknown()).optional(),
    schedulingRules: z.record(z.string(), z.unknown()).optional(),
    dashboard: z.record(z.string(), z.unknown()).optional(),
    performanceCoaching: z.record(z.string(), z.unknown()).optional(),
    dispatchAssistant: z.record(z.string(), z.unknown()).optional(),
    automatedPosts: z.record(z.string(), z.unknown()).optional(),
    aiAssistant: z.record(z.string(), z.unknown()).optional(),
    messaging: z
      .object({
        driversCanMessageAnyone: z.boolean().optional(),
      })
      .optional(),
    notifications: z
      .object({
        events: z
          .record(
            z.string(),
            z
              .object({
                web: z.boolean().optional(),
                email: z.boolean().optional(),
                mobile: z.boolean().optional(),
                ack: z.boolean().optional(),
              })
              .optional()
          )
          .optional(),
      })
      .optional(),
  })
  .strict();