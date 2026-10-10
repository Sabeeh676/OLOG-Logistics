import { z } from "zod";

export const importAmazonPerformanceSchema = z.object({
  sourceUrl: z.string().url(),
  pageTitle: z.string().max(300).optional().nullable(),
  rawText: z.string().min(20, "Page text is empty.").max(80_000),
});
