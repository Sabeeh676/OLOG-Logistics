import { z } from "zod";

export const registerPushTokenSchema = z.object({
  token: z.string().min(10),
  platform: z.enum(["ios", "android", "web"]),
});

export const unregisterPushTokenSchema = z.object({
  token: z.string().min(10),
});
