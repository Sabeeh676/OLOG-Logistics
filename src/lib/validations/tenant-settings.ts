import { z } from "zod";
import { TENANT_MODULE_SLUGS } from "@/lib/modules/registry";
import { getConfigurableNavHrefs } from "@/lib/navigation/configurable-nav";
import { parseNavOrder } from "@/lib/navigation/nav-order";

const enabledModulesSchema = z
  .object(
    Object.fromEntries(
      TENANT_MODULE_SLUGS.map((slug) => [slug, z.boolean()])
    ) as Record<(typeof TENANT_MODULE_SLUGS)[number], z.ZodBoolean>
  )
  .partial();

const navOrderSchema = z
  .array(z.string().min(1))
  .max(64)
  .transform((value) => parseNavOrder(value, getConfigurableNavHrefs()));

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
  enabledModules: enabledModulesSchema.optional(),
  navOrder: navOrderSchema.optional(),
});
