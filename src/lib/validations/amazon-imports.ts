import { z } from "zod";

export const importAmazonPageSchema = z.object({
  sourceUrl: z.string().url(),
  pageTitle: z.string().max(300).optional().nullable(),
  rawText: z.string().min(20, "This Amazon page did not have any text to import.").max(80_000),
});

export const importAmazonFeedsSchema = z.object({
  station: z.string().min(2).max(8),
  boardDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  feeds: z.record(z.string(), z.unknown()),
  errors: z.record(z.string(), z.string()).optional(),
  skipped: z.array(z.string()).optional(),
});

export const importDvicTimesSchema = z.object({
  items: z
    .array(
      z.object({
        label: z.string().min(1).max(40),
        detail: z.string().max(80).nullable().optional(),
        driver: z.string().max(120).nullable().optional(),
        date: z.string().max(20).nullable().optional(),
        fleetType: z.string().max(80).nullable().optional(),
        seconds: z.number().finite().nullable().optional(),
        van: z.string().max(32).nullable().optional(),
      })
    )
    .min(1)
    .max(2000),
});
