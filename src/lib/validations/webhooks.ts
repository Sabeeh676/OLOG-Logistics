import { z } from "zod";
import { WEBHOOK_EVENTS } from "@/lib/webhooks/types";

export const createWebhookEndpointSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  url: z.string().trim().url("Enter a valid URL"),
  events: z
    .array(z.enum(WEBHOOK_EVENTS))
    .min(1, "Select at least one event"),
  isActive: z.boolean().optional(),
});

export const updateWebhookEndpointSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  url: z.string().trim().url().optional(),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).optional(),
  isActive: z.boolean().optional(),
});
