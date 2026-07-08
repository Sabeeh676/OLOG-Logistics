import { z } from "zod";

const alertLevelEnum = z.enum(["LOW", "NORMAL", "MEDIUM", "HIGH"]);

export const createCatalogItemSchema = z.object({
  category: z.string().min(1).max(120),
  name: z.string().min(1).max(240),
  sortOrder: z.number().int().min(0).optional(),
});

export const updateCatalogItemSchema = createCatalogItemSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const profileItemSchema = z.object({
  catalogItemId: z.string().uuid(),
  intervalMiles: z.number().int().min(100).max(500_000),
  alertLevel: alertLevelEnum.default("NORMAL"),
});

export const createMaintenanceProfileSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  items: z.array(profileItemSchema).min(1, "Add at least one service to the profile."),
});

export const updateMaintenanceProfileSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  items: z.array(profileItemSchema).min(1).optional(),
});
