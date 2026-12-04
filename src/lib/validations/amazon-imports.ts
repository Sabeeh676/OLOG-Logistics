import { z } from "zod";

export const importAmazonPageSchema = z.object({
  sourceUrl: z.string().url(),
  pageTitle: z.string().max(300).optional().nullable(),
  rawText: z.string().min(20, "This Amazon page did not have any text to import.").max(80_000),
});
