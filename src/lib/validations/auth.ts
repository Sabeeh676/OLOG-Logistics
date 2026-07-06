import { z } from "zod";

export const activateSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(12),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12),
});

export const updateSecuritySchema = z.object({
  mfaEnabled: z.boolean(),
});

export const mfaCodeSchema = z.object({
  code: z.string().min(6).max(16),
});

export const mfaVerifyLoginSchema = z.object({
  challengeToken: z.string().min(1),
  code: z.string().min(6).max(16),
});

export const mfaDisableSchema = z.object({
  password: z.string().min(1),
  code: z.string().min(6).max(16).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
  delivery: z.enum(["sms", "email", "auto"]).default("auto"),
});
